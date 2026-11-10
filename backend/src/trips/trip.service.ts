import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { NotificationService } from '../notifications/notification.service';
import { InteractionService } from '../interactions/interaction.service';
import { Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import { AiCustomizationProposal, CreateTripInput, CustomizeTripInput, Trip, TripDayMeta, TripItem, TripLineage, TripStatus, TripVisibility } from './trip.types';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ITEM_KINDS = new Set(['PLACE', 'RESTAURANT', 'ACCOMMODATION', 'ACTIVITY', 'TRANSPORT', 'NOTE']);
const ITEM_SOURCES = new Set(['AI_GENERATED', 'USER_EDITED', 'REFERENCE_ONLY']);
const MAX_ITEMS = 300;

/** Relations always loaded so a Trip row can be mapped to the domain `Trip`. */
const TRIP_INCLUDE = {
  days: {
    orderBy: { dayIndex: 'asc' },
    include: {
      items: {
        orderBy: { orderIndex: 'asc' },
        include: {
          place: { select: { lat: true, lng: true, addressLine: true, city: true, ratingAvg: true } },
          restaurant: { select: { lat: true, lng: true, addressLine: true, city: true, ratingAvg: true } },
          accommodation: { select: { lat: true, lng: true, addressLine: true, city: true, ratingAvg: true } },
        },
      },
    },
  },
  sourceTrip: { select: { title: true, ownerId: true } },
} satisfies Prisma.TripInclude;

type TripRow = Prisma.TripGetPayload<{ include: typeof TRIP_INCLUDE }>;

@Injectable()
export class TripService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly interactions?: InteractionService,
  ) {}

  async create(input: CreateTripInput): Promise<Trip> {
    if (!input.ownerId.trim() || !input.title?.trim() || !input.destination?.trim())
      throw new BadRequestException('Trip owner, title and destination are required.');
    const items = this.sanitizeItems(input.items ?? []);
    const meta = this.sanitizeDayMeta(input.days);
    const dates = this.sortedDates(items, meta);
    const row = await this.prisma.trip.create({
      data: {
        id: randomUUID(),
        ownerId: input.ownerId,
        title: input.title.trim().slice(0, 200),
        destinationSummary: input.destination.trim().slice(0, 200),
        startDate: this.toDate(input.startDate) ?? this.toDate(dates[0]),
        endDate: this.toDate(input.endDate) ?? this.toDate(dates.at(-1)),
        travelers: this.toSmallInt(input.travelers),
        budgetMinor: this.toBigInt(input.budgetMinor),
        currency: 'VND',
        status: 'DRAFT',
        visibility: 'PRIVATE',
        moderationState: 'NONE',
        fingerprintVersion: 1,
        days: { create: await this.toDaysCreate(items, meta) },
      },
      include: TRIP_INCLUDE,
    });
    this.trackItemDiff(input.ownerId, [], items);
    return this.toDomain(row);
  }

  /** Server-side add_to_trip / remove_from_trip for catalog-backed items (fire-and-forget). */
  private trackItemDiff(userId: string, before: TripItem[], after: TripItem[]): void {
    if (!this.interactions) return;
    try {
      const key = (i: TripItem) => `${i.kind}|${i.entityId}`;
      const catalog = (i: TripItem) => (i.kind === 'PLACE' || i.kind === 'RESTAURANT' || i.kind === 'ACCOMMODATION') && !!i.entityId;
      const had = new Map(before.filter(catalog).map((i) => [key(i), i]));
      const has = new Map(after.filter(catalog).map((i) => [key(i), i]));
      for (const [k, i] of has) if (!had.has(k)) this.interactions.track(userId, i.kind as 'PLACE', i.entityId!, 'add_to_trip');
      for (const [k, i] of had) if (!has.has(k)) this.interactions.track(userId, i.kind as 'PLACE', i.entityId!, 'remove_from_trip');
    } catch {
      /* logging must never affect the trip */
    }
  }

  async list(ownerId: string): Promise<Trip[]> {
    const rows = await this.prisma.trip.findMany({
      where: { ownerId, deletedAt: null },
      include: TRIP_INCLUDE,
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => this.toDomain(row));
  }

  /** Only approved public trips appear in the community feed. */
  async listPublic(): Promise<Trip[]> {
    const rows = await this.prisma.trip.findMany({
      where: { visibility: 'PUBLIC', moderationState: 'APPROVED', deletedAt: null },
      include: TRIP_INCLUDE,
      // Newest shares first.
      orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map((row) => this.toDomain(row));
  }

  /** Admin-pinned sample itineraries (still public + approved), in curated order; empty when none are pinned. */
  async listSamples(): Promise<Trip[]> {
    const rows = await this.prisma.trip.findMany({
      where: { isSample: true, sampleHidden: false, visibility: 'PUBLIC', moderationState: 'APPROVED', deletedAt: null },
      include: TRIP_INCLUDE,
      orderBy: [{ sampleOrder: 'asc' }, { publishedAt: 'desc' }],
    });
    return rows.map((row) => this.toDomain(row));
  }

  /** Admin/moderator approves a trip that is pending moderation. */
  async approveModeration(id: string, actorId: string): Promise<Trip> {
    const row = await this.loadRow(id);
    if (!row) throw new NotFoundException('Trip not found.');
    if (!actorId.trim()) throw new ForbiddenException('Moderator identity is required.');
    if (row.visibility !== 'PUBLIC')
      throw new BadRequestException('Only public trips can be approved.');
    if (row.moderationState !== 'PENDING')
      throw new BadRequestException('Trip is not awaiting moderation.');
    const updated = await this.prisma.trip.update({
      where: { id },
      data: { moderationState: 'APPROVED' },
      include: TRIP_INCLUDE,
    });
    return this.toDomain(updated);
  }

  /** Admin queue of shared trips by moderation state (default: waiting for review). */
  async listForModeration(
    state: 'PENDING' | 'APPROVED' | 'REJECTED' | 'HIDDEN' = 'PENDING',
  ): Promise<Array<{ trip: Trip; ownerName: string | null; publishedAt: string | null }>> {
    const rows = await this.prisma.trip.findMany({
      where: { visibility: { not: 'PRIVATE' }, moderationState: state, deletedAt: null },
      include: { ...TRIP_INCLUDE, owner: { select: { displayName: true } } },
      orderBy: { publishedAt: 'desc' },
      take: 100,
    });
    return rows.map((row) => ({
      trip: this.toDomain(row),
      ownerName: row.owner?.displayName ?? null,
      publishedAt: row.publishedAt?.toISOString() ?? null,
    }));
  }

  /** Admin decision on a shared trip. Rejecting/hiding takes it out of the community feed. */
  async moderate(id: string, actorId: string, action: 'APPROVE' | 'REJECT' | 'HIDE'): Promise<Trip> {
    const row = await this.loadRow(id);
    if (!row) throw new NotFoundException('Trip not found.');
    if (!actorId.trim()) throw new ForbiddenException('Moderator identity is required.');
    if (row.visibility === 'PRIVATE') throw new BadRequestException('Only shared trips can be moderated.');
    const moderationState = action === 'APPROVE' ? 'APPROVED' : action === 'REJECT' ? 'REJECTED' : 'HIDDEN';
    const updated = await this.prisma.trip.update({
      where: { id },
      data: { moderationState },
      include: TRIP_INCLUDE,
    });
    const trip = this.toDomain(updated);
    if (action !== 'HIDE') {
      void this.notifications?.notify(trip.ownerId, {
        type: `trip.${action.toLowerCase()}`,
        title: action === 'APPROVE' ? 'Lịch trình của bạn đã được đăng' : 'Lịch trình chưa được đăng',
        body: action === 'APPROVE'
          ? `"${trip.title}" đã xuất hiện trong Cộng đồng.`
          : `"${trip.title}" chưa đáp ứng quy định cộng đồng nên chưa được đăng.`,
        deepLink: `/community/${trip.id}`,
        payload: { tripId: trip.id, moderationState },
      });
    }
    return trip;
  }

  async get(id: string, actorId: string): Promise<Trip> {
    const row = await this.loadRow(id);
    if (!row) throw new NotFoundException('Trip not found.');
    if (row.ownerId !== actorId && row.visibility === 'PRIVATE')
      throw new ForbiddenException('Trip is private.');
    return this.toDomain(row);
  }

  async transition(id: string, actorId: string, status: TripStatus): Promise<Trip> {
    const trip = await this.get(id, actorId);
    if (trip.ownerId !== actorId)
      throw new ForbiddenException('Only the owner can change trip status.');
    const allowed: Record<TripStatus, TripStatus[]> = {
      DRAFT: ['PLANNED', 'ARCHIVED'],
      PLANNED: ['UPCOMING', 'DRAFT', 'ARCHIVED'],
      UPCOMING: ['IN_PROGRESS', 'ARCHIVED'],
      IN_PROGRESS: ['COMPLETED', 'ARCHIVED'],
      COMPLETED: ['ARCHIVED'],
      ARCHIVED: [],
    };
    if (!allowed[trip.status].includes(status))
      throw new BadRequestException(`Cannot transition ${trip.status} to ${status}.`);
    const updated = await this.prisma.trip.update({
      where: { id },
      data: { status },
      include: TRIP_INCLUDE,
    });
    return this.toDomain(updated);
  }

  async publish(
    id: string,
    actorId: string,
    visibility: Exclude<TripVisibility, 'PRIVATE'>,
  ): Promise<Trip> {
    const trip = await this.get(id, actorId);
    if (trip.ownerId !== actorId)
      throw new ForbiddenException('Only the owner can publish a trip.');
    if (trip.items.length === 0)
      throw new BadRequestException('Add at least one itinerary item before publishing.');
    const updated = await this.prisma.trip.update({
      where: { id },
      data: { visibility, moderationState: 'PENDING', publishedAt: new Date() },
      include: TRIP_INCLUDE,
    });
    return this.toDomain(updated);
  }

  async derive(id: string, actorId: string): Promise<Trip> {
    const candidate = await this.loadRow(id);
    if (!candidate) throw new NotFoundException('Trip not found.');
    if (candidate.ownerId !== actorId && candidate.visibility === 'PRIVATE') {
      // A derived copy may continue a public trip's derivation chain without
      // exposing or mutating the private copy itself.
      const root = candidate.sourceTripId ? await this.loadRow(candidate.sourceTripId) : null;
      if (!root || root.visibility !== 'PUBLIC' || root.moderationState !== 'APPROVED') {
        throw new ForbiddenException('Cannot derive a private trip.');
      }
    }
    const source = this.toDomain(candidate);
    const row = await this.prisma.trip.create({
      data: {
        id: randomUUID(),
        ownerId: actorId,
        title: `${source.title} — bản của tôi`,
        destinationSummary: source.destination,
        startDate: this.toDate(source.startDate),
        endDate: this.toDate(source.endDate),
        travelers: this.toSmallInt(source.travelers),
        budgetMinor: this.toBigInt(source.budgetMinor),
        currency: 'VND',
        status: 'DRAFT',
        visibility: 'PRIVATE',
        moderationState: 'NONE',
        sourceTripId: source.id,
        sourceTripVersion: source.fingerprintVersion,
        fingerprintVersion: 1,
        days: {
          create: await this.toDaysCreate(
            source.items.map((item) => ({
              ...item,
              id: randomUUID(),
              source: 'REFERENCE_ONLY' as const,
            })),
            source.days,
          ),
        },
      },
      include: TRIP_INCLUDE,
    });
    return this.toDomain(row);
  }

  async lineage(id: string, actorId: string): Promise<TripLineage> {
    const trip = await this.get(id, actorId);
    const sourceTripId = trip.sourceTripId ?? trip.id;
    if (sourceTripId !== trip.id && trip.ownerId !== actorId) {
      throw new ForbiddenException('Only the derived trip owner can view lineage.');
    }
    const source = await this.get(sourceTripId, trip.ownerId);
    const derived = await this.prisma.trip.findMany({
      where: { sourceTripId: source.id, deletedAt: null },
      select: { id: true },
    });
    return {
      sourceTripId: source.id,
      sourceVersion: trip.sourceVersion ?? source.fingerprintVersion,
      derivedTripIds: derived.map((entry) => entry.id),
    };
  }

  async customize(id: string, actorId: string, input: Omit<CustomizeTripInput, 'actorId'>): Promise<Trip> {
    const trip = await this.get(id, actorId);
    if (trip.ownerId !== actorId) throw new ForbiddenException('Only the owner can customize this trip.');
    let title = trip.title;
    let items = [...trip.items];
    if (input.title !== undefined) {
      if (!input.title.trim()) throw new BadRequestException('Trip title cannot be empty.');
      title = input.title.trim();
    }
    // Remove items by current id (derived copies no longer track a source item id).
    if (input.removeItemIds !== undefined && input.removeItemIds.length > 0) {
      const removeSet = new Set(input.removeItemIds);
      items = items.filter((item) => !removeSet.has(item.id));
    }
    // Reorder/filter by itemIds (subset selection)
    if (input.itemIds !== undefined) {
      const selected = new Set(input.itemIds);
      if (selected.size !== input.itemIds.length) throw new BadRequestException('Duplicate itinerary item IDs are not allowed.');
      if (input.itemIds.some((itemId) => !items.some((item) => item.id === itemId))) throw new BadRequestException('Unknown itinerary item ID.');
      items = input.itemIds.map((itemId) => items.find((item) => item.id === itemId)!);
    }
    // Full replacement
    if (input.items !== undefined) {
      items = this.sanitizeItems(input.items).map((item) => ({ ...item, id: item.id || randomUUID(), source: 'USER_EDITED' as const }));
    }
    // Append new items
    if (input.addItems !== undefined && input.addItems.length > 0) {
      for (const item of input.addItems) {
        items.push({
          ...item,
          id: item.id || randomUUID(),
          source: item.source || 'USER_EDITED',
        });
      }
    }
    items = this.sanitizeItems(items);
    const meta = this.sanitizeDayMeta(input.days ?? trip.days);
    const dates = this.sortedDates(items, meta);
    const updated = await this.prisma.trip.update({
      where: { id },
      data: {
        title,
        ...(input.startDate !== undefined || dates.length > 0
          ? { startDate: this.toDate(input.startDate) ?? this.toDate(dates[0]) }
          : {}),
        ...(input.endDate !== undefined || dates.length > 0
          ? { endDate: this.toDate(input.endDate) ?? this.toDate(dates.at(-1)) }
          : {}),
        ...(input.travelers !== undefined ? { travelers: this.toSmallInt(input.travelers) } : {}),
        ...(input.budgetMinor !== undefined ? { budgetMinor: this.toBigInt(input.budgetMinor) } : {}),
        days: { deleteMany: {}, create: await this.toDaysCreate(items, meta) },
      },
      include: TRIP_INCLUDE,
    });
    this.trackItemDiff(actorId, trip.items, items);
    return this.toDomain(updated);
  }

  async proposeAiCustomization(id: string, actorId: string, request: { removeKinds?: TripItem['kind'][]; rationale?: string }): Promise<AiCustomizationProposal> {
    const trip = await this.get(id, actorId);
    const removeKinds = new Set(request.removeKinds ?? []);
    return {
      sourceTripId: trip.sourceTripId ?? trip.id,
      sourceVersion: trip.sourceVersion ?? trip.fingerprintVersion,
      rationale: request.rationale?.trim() || 'Đề xuất được tạo từ các lựa chọn của bạn; hãy xem lại trước khi áp dụng.',
      proposedItems: trip.items.filter((item) => !removeKinds.has(item.kind)).map((item) => ({ ...item })),
    };
  }

  async fingerprint(id: string, actorId: string): Promise<{ version: 1; hash: string }> {
    const trip = await this.get(id, actorId);
    const canonical = JSON.stringify(
      trip.items
        .map(({ entityId, kind, date, startTime }) => ({
          entityId,
          kind,
          date,
          startTime,
        }))
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    );
    return { version: 1, hash: createHash('sha256').update(canonical).digest('hex') };
  }

  // ─── Mapping helpers ───

  private async loadRow(id: string): Promise<TripRow | null> {
    return this.prisma.trip.findFirst({
      where: { id, deletedAt: null },
      include: TRIP_INCLUDE,
    });
  }

  private toDomain(row: TripRow): Trip {
    const items: TripItem[] = [];
    const days: TripDayMeta[] = [];
    for (const day of row.days) {
      const date = day.date ? day.date.toISOString().slice(0, 10) : '';
      days.push({
        date,
        ...(day.title ? { title: day.title } : {}),
        ...(day.note ? { note: day.note } : {}),
      });
      for (const item of day.items) {
        const itemAny = item as any;
        const snap = (item.snapshot && typeof item.snapshot === 'object' ? item.snapshot : {}) as Record<string, any>;
        const entity = itemAny.place ?? itemAny.restaurant ?? itemAny.accommodation;
        const num = (value: unknown): number | undefined =>
          value !== null && value !== undefined && Number.isFinite(Number(value)) ? Number(value) : undefined;
        // The snapshot is the plan as the user saw it; the catalog row only fills gaps.
        const lat = num(snap.lat) ?? num(entity?.lat);
        const lng = num(snap.lng) ?? num(entity?.lng);
        const usable = lat !== undefined && lng !== undefined && !(lat === 0 && lng === 0);
        const cost = item.estimatedCostMinor != null ? Number(item.estimatedCostMinor) : undefined;
        const costSource: TripItem['costSource'] =
          snap.costSource === 'VND_CATALOG' || snap.costSource === 'MANUAL' || snap.costSource === 'UNKNOWN'
            ? snap.costSource
            : cost && cost > 0
              ? 'MANUAL'
              : 'UNKNOWN';

        items.push({
          id: item.id,
          entityId: item.placeId ?? item.restaurantId ?? item.accommodationId ?? snap.entityId ?? undefined,
          kind: item.kind,
          title: item.titleSnapshot,
          date,
          startTime: item.startTime ?? undefined,
          endTime: item.endTime ?? undefined,
          durationMinutes: item.durationMinutes ?? undefined,
          note: item.note ?? undefined,
          estimatedCostMinor: cost,
          unitCostMinor: num(snap.unitCostMinor),
          quantity: num(snap.quantity),
          costSource,
          source: item.source === 'AI_MANUAL' ? 'AI_GENERATED' : item.source,
          latitude: usable ? lat : undefined,
          longitude: usable ? lng : undefined,
          address: snap.address ?? entity?.addressLine ?? undefined,
          city: snap.city ?? entity?.city ?? undefined,
          rating: num(snap.rating) ?? num(entity?.ratingAvg),
          imageUrl: typeof snap.imageUrl === 'string' && snap.imageUrl ? snap.imageUrl : undefined,
          slug: typeof snap.slug === 'string' && snap.slug ? snap.slug : undefined,
          hours: typeof snap.hours === 'string' && snap.hours ? snap.hours : undefined,
          openStatus: snap.openStatus === 'OPEN' || snap.openStatus === 'CLOSED' ? snap.openStatus : undefined,
          provider: typeof snap.provider === 'string' && snap.provider ? snap.provider : undefined,
          rationale: item.aiRationale ?? undefined,
          travelMinutesFromPrevious: item.travelMinutesFromPrevious ?? undefined,
          distanceMetersFromPrevious: item.distanceMetersFromPrevious ?? undefined,
          lodging:
            item.kind === 'ACCOMMODATION' && snap.lodging && typeof snap.lodging === 'object'
              ? (snap.lodging as TripItem['lodging'])
              : undefined,
        });
      }
    }
    return {
      id: row.id,
      ownerId: row.ownerId,
      title: row.title,
      destination: row.destinationSummary ?? '',
      status: row.status,
      visibility: row.visibility,
      moderation: row.moderationState,
      items,
      days,
      startDate: row.startDate ? row.startDate.toISOString().slice(0, 10) : undefined,
      endDate: row.endDate ? row.endDate.toISOString().slice(0, 10) : undefined,
      travelers: row.travelers ?? undefined,
      budgetMinor: row.budgetMinor != null ? Number(row.budgetMinor) : undefined,
      currency: row.currency ?? undefined,
      sourceTripId: row.sourceTripId ?? undefined,
      sourceVersion: row.sourceTripVersion ?? undefined,
      derivedFrom: row.sourceTripId
        ? {
            sourceTitle: row.sourceTrip?.title ?? '',
            sourceOwnerId: row.sourceTrip?.ownerId ?? '',
            derivedAt: row.createdAt.toISOString(),
          }
        : undefined,
      fingerprintVersion: 1,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  // ─── Input hygiene: reject bad payloads with 400 instead of a Prisma 500 ───

  private sanitizeItems(items: TripItem[]): TripItem[] {
    if (!Array.isArray(items)) throw new BadRequestException('Trip items must be a list.');
    if (items.length > MAX_ITEMS) throw new BadRequestException(`A trip can hold at most ${MAX_ITEMS} items.`);
    return items.map((item, index) => {
      const label = `Item #${index + 1}`;
      if (!item || typeof item.title !== 'string' || !item.title.trim())
        throw new BadRequestException(`${label}: title is required.`);
      if (typeof item.date !== 'string' || !DATE_RE.test(item.date))
        throw new BadRequestException(`${label}: date must be YYYY-MM-DD.`);
      const kind = ITEM_KINDS.has(item.kind) ? item.kind : 'PLACE';
      const source = ITEM_SOURCES.has(item.source) ? item.source : 'USER_EDITED';
      const time = (value: unknown) => (typeof value === 'string' && TIME_RE.test(value) ? value : undefined);
      const startTime = time(item.startTime);
      const endTime = time(item.endTime);
      const finite = (value: unknown): number | undefined =>
        value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : undefined;
      const lat = finite(item.latitude);
      const lng = finite(item.longitude);
      const realCoords = lat !== undefined && lng !== undefined && !(lat === 0 && lng === 0);
      return {
        ...item,
        kind,
        source,
        title: item.title.trim().slice(0, 200),
        startTime,
        endTime: endTime && (!startTime || endTime > startTime) ? endTime : undefined,
        note: typeof item.note === 'string' ? item.note.slice(0, 1000) : undefined,
        estimatedCostMinor: finite(item.estimatedCostMinor),
        latitude: realCoords ? lat : undefined,
        longitude: realCoords ? lng : undefined,
        imageUrl:
          typeof item.imageUrl === 'string' && /^https?:\/\//i.test(item.imageUrl)
            ? item.imageUrl.slice(0, 1000)
            : undefined,
      } as TripItem;
    });
  }

  private sanitizeDayMeta(meta?: TripDayMeta[]): TripDayMeta[] {
    if (!Array.isArray(meta)) return [];
    return meta
      .filter((entry) => entry && typeof entry.date === 'string' && DATE_RE.test(entry.date))
      .map((entry) => ({
        date: entry.date,
        ...(typeof entry.title === 'string' && entry.title.trim() ? { title: entry.title.trim().slice(0, 120) } : {}),
        ...(typeof entry.note === 'string' && entry.note.trim() ? { note: entry.note.trim().slice(0, 500) } : {}),
      }));
  }

  private sortedDates(items: TripItem[], meta: TripDayMeta[]): string[] {
    const dates = new Set<string>();
    for (const entry of meta) dates.add(entry.date);
    for (const item of items) if (item.date) dates.add(item.date);
    return [...dates].sort();
  }

  private toDate(value?: string | null): Date | null {
    return typeof value === 'string' && DATE_RE.test(value) ? new Date(`${value}T00:00:00.000Z`) : null;
  }

  private toSmallInt(value: unknown): number | null {
    const n = Number(value);
    return Number.isInteger(n) && n >= 1 && n <= 100 ? n : null;
  }

  private toBigInt(value: unknown): bigint | null {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? BigInt(Math.trunc(n)) : null;
  }

  /** Group a flat itinerary into TripDay rows (one per date, incl. empty planned days) with ordered TripItem rows. */
  private async toDaysCreate(
    items: TripItem[],
    meta: TripDayMeta[] = [],
  ): Promise<Prisma.TripDayCreateWithoutTripInput[]> {
    const candidateUuids = [
      ...new Set(items.map((i) => i.entityId).filter((id): id is string => typeof id === 'string' && UUID_RE.test(id))),
    ];

    const [validPlaces, validRestaurants, validAccommodations] =
      candidateUuids.length > 0
        ? await Promise.all([
            this.prisma.place?.findMany
              ? this.prisma.place.findMany({ where: { id: { in: candidateUuids } }, select: { id: true } })
              : [],
            this.prisma.restaurant?.findMany
              ? this.prisma.restaurant.findMany({ where: { id: { in: candidateUuids } }, select: { id: true } })
              : [],
            this.prisma.accommodation?.findMany
              ? this.prisma.accommodation.findMany({ where: { id: { in: candidateUuids } }, select: { id: true } })
              : [],
          ])
        : [[], [], []];

    const placeSet = new Set(validPlaces.map((p) => p.id));
    const restaurantSet = new Set(validRestaurants.map((r) => r.id));
    const accommodationSet = new Set(validAccommodations.map((a) => a.id));

    const byDate = new Map<string, TripItem[]>();
    for (const entry of meta) byDate.set(entry.date, []);
    for (const item of items) {
      const key = item.date ?? '';
      const existing = byDate.get(key);
      if (existing) existing.push(item);
      else byDate.set(key, [item]);
    }
    const metaByDate = new Map(meta.map((entry) => [entry.date, entry]));
    // Chronological days; the undated bucket (legacy) goes last.
    const keys = [...byDate.keys()].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)));
    return keys.map((date, dayIndex) => {
      // Stable sort: the lodging stays first, the rest follow the clock.
      const dayItems = [...(byDate.get(date) ?? [])].sort((a, b) => {
        if (a.kind === 'ACCOMMODATION' && b.kind !== 'ACCOMMODATION') return -1;
        if (b.kind === 'ACCOMMODATION' && a.kind !== 'ACCOMMODATION') return 1;
        return (a.startTime ?? '99:99').localeCompare(b.startTime ?? '99:99');
      });
      const info = metaByDate.get(date);
      return {
        dayIndex,
        date: date ? new Date(`${date}T00:00:00.000Z`) : null,
        title: info?.title ?? null,
        note: info?.note ?? null,
        items: {
          create: dayItems.map((item, orderIndex) =>
            this.toItemCreate(item, orderIndex, placeSet, restaurantSet, accommodationSet),
          ),
        },
      };
    });
  }

  private toItemCreate(
    item: TripItem,
    orderIndex: number,
    validPlaces?: Set<string>,
    validRestaurants?: Set<string>,
    validAccommodations?: Set<string>,
  ): Prisma.TripItemUncheckedCreateWithoutTripDayInput {
    // Client-supplied ids are display keys, not database UUIDs — always mint a
    // fresh id, and only link catalog rows when the reference is a real verified UUID.
    // This keeps AI-generated, hand-added, and discovered points persistable without FK errors.
    const rawId = typeof item.entityId === 'string' && UUID_RE.test(item.entityId) ? item.entityId : null;

    const placeId =
      rawId && (!validPlaces || validPlaces.has(rawId)) && item.kind === 'PLACE' ? rawId : null;
    const restaurantId =
      rawId && (!validRestaurants || validRestaurants.has(rawId)) && item.kind === 'RESTAURANT' ? rawId : null;
    const accommodationId =
      rawId && (!validAccommodations || validAccommodations.has(rawId)) && item.kind === 'ACCOMMODATION'
        ? rawId
        : null;

    const finiteNumber = (value: unknown): number | undefined =>
      value !== undefined && value !== null && Number.isFinite(Number(value)) ? Number(value) : undefined;
    const snapshot: Record<string, unknown> = {
      ...(item.imageUrl ? { imageUrl: item.imageUrl } : {}),
      ...(item.latitude !== undefined ? { lat: item.latitude } : {}),
      ...(item.longitude !== undefined ? { lng: item.longitude } : {}),
      ...(item.address ? { address: item.address } : {}),
      ...(item.city ? { city: item.city } : {}),
      ...(finiteNumber(item.rating) !== undefined ? { rating: finiteNumber(item.rating) } : {}),
      ...(item.slug ? { slug: item.slug } : {}),
      ...(typeof item.hours === 'string' && item.hours ? { hours: item.hours.slice(0, 200) } : {}),
      ...(item.openStatus === 'OPEN' || item.openStatus === 'CLOSED' ? { openStatus: item.openStatus } : {}),
      ...(typeof item.provider === 'string' && item.provider ? { provider: item.provider.slice(0, 60) } : {}),
      ...(item.costSource ? { costSource: item.costSource } : {}),
      ...(finiteNumber(item.unitCostMinor) !== undefined ? { unitCostMinor: finiteNumber(item.unitCostMinor) } : {}),
      ...(finiteNumber(item.quantity) !== undefined ? { quantity: finiteNumber(item.quantity) } : {}),
      ...(rawId && !placeId && !restaurantId && !accommodationId ? { entityId: rawId } : {}),
      ...(item.kind === 'ACCOMMODATION' && item.lodging ? { lodging: item.lodging } : {}),
    };
    const wholeNumber = (value: unknown): number | null => {
      const n = finiteNumber(value);
      return n !== undefined && n >= 0 ? Math.trunc(n) : null;
    };

    return {
      id: randomUUID(),
      orderIndex,
      kind: item.kind,
      source: item.source,
      titleSnapshot: item.title,
      startTime: item.startTime ?? null,
      endTime: item.endTime ?? null,
      durationMinutes: wholeNumber(item.durationMinutes),
      note: item.note ?? null,
      aiRationale: typeof item.rationale === 'string' && item.rationale ? item.rationale.slice(0, 500) : null,
      travelMinutesFromPrevious: wholeNumber(item.travelMinutesFromPrevious),
      distanceMetersFromPrevious: wholeNumber(item.distanceMetersFromPrevious),
      // Manual edits are trusted; catalog prices stay as-is. Unknown stays NULL.
      estimatedCostMinor:
        Number.isFinite(Number(item.estimatedCostMinor)) && Number(item.estimatedCostMinor) > 0
          ? BigInt(Math.trunc(Number(item.estimatedCostMinor)))
          : null,
      snapshot: Object.keys(snapshot).length > 0 ? (snapshot as Prisma.InputJsonValue) : Prisma.JsonNull,
      placeId,
      restaurantId,
      accommodationId,
    };
  }
}
