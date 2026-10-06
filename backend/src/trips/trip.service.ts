import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import { AiCustomizationProposal, CreateTripInput, CustomizeTripInput, Trip, TripItem, TripLineage, TripStatus, TripVisibility } from './trip.types';

/** Relations always loaded so a Trip row can be mapped to the domain `Trip`. */
const TRIP_INCLUDE = {
  days: {
    orderBy: { dayIndex: 'asc' },
    include: { items: { orderBy: { orderIndex: 'asc' } } },
  },
  sourceTrip: { select: { title: true, ownerId: true } },
} satisfies Prisma.TripInclude;

type TripRow = Prisma.TripGetPayload<{ include: typeof TRIP_INCLUDE }>;

@Injectable()
export class TripService {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateTripInput): Promise<Trip> {
    if (!input.ownerId.trim() || !input.title.trim() || !input.destination.trim())
      throw new BadRequestException('Trip owner, title and destination are required.');
    const items = input.items ?? [];
    const row = await this.prisma.trip.create({
      data: {
        id: randomUUID(),
        ownerId: input.ownerId,
        title: input.title.trim(),
        destinationSummary: input.destination.trim(),
        status: 'DRAFT',
        visibility: 'PRIVATE',
        moderationState: 'NONE',
        fingerprintVersion: 1,
        days: { create: this.toDaysCreate(items) },
      },
      include: TRIP_INCLUDE,
    });
    return this.toDomain(row);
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
      orderBy: { createdAt: 'asc' },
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
        status: 'DRAFT',
        visibility: 'PRIVATE',
        moderationState: 'NONE',
        sourceTripId: source.id,
        sourceTripVersion: source.fingerprintVersion,
        fingerprintVersion: 1,
        days: {
          create: this.toDaysCreate(
            source.items.map((item) => ({
              ...item,
              id: randomUUID(),
              source: 'REFERENCE_ONLY' as const,
            })),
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
      items = input.items.map((item) => ({ ...item, id: item.id || randomUUID(), source: 'USER_EDITED' as const }));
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
    const updated = await this.prisma.trip.update({
      where: { id },
      data: { title, days: { deleteMany: {}, create: this.toDaysCreate(items) } },
      include: TRIP_INCLUDE,
    });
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
    for (const day of row.days) {
      const date = day.date ? day.date.toISOString().slice(0, 10) : '';
      for (const item of day.items) {
        items.push({
          id: item.id,
          entityId: item.placeId ?? item.restaurantId ?? item.accommodationId ?? undefined,
          kind: item.kind,
          title: item.titleSnapshot,
          date,
          startTime: item.startTime ?? undefined,
          note: item.note ?? undefined,
          source: item.source === 'AI_MANUAL' ? 'AI_GENERATED' : item.source,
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

  /** Group a flat itinerary into TripDay rows (one per date) with ordered TripItem rows. */
  private toDaysCreate(items: TripItem[]): Prisma.TripDayCreateWithoutTripInput[] {
    const byDate = new Map<string, TripItem[]>();
    for (const item of items) {
      const key = item.date ?? '';
      const existing = byDate.get(key);
      if (existing) existing.push(item);
      else byDate.set(key, [item]);
    }
    return [...byDate.entries()].map(([date, dayItems], dayIndex) => ({
      dayIndex,
      date: date ? new Date(`${date}T00:00:00.000Z`) : null,
      items: {
        create: dayItems.map((item, orderIndex) => this.toItemCreate(item, orderIndex)),
      },
    }));
  }

  private toItemCreate(item: TripItem, orderIndex: number): Prisma.TripItemUncheckedCreateWithoutTripDayInput {
    return {
      id: item.id,
      orderIndex,
      kind: item.kind,
      source: item.source,
      titleSnapshot: item.title,
      startTime: item.startTime ?? null,
      note: item.note ?? null,
      placeId: item.kind === 'PLACE' ? item.entityId ?? null : null,
      restaurantId: item.kind === 'RESTAURANT' ? item.entityId ?? null : null,
      accommodationId: item.kind === 'ACCOMMODATION' ? item.entityId ?? null : null,
    };
  }
}
