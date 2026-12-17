import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { NotificationService } from '../notifications/notification.service';
import { InteractionService } from '../interactions/interaction.service';
import { Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import {
  AvailabilityDay,
  AvailabilityResponse,
  Booking,
  BookingActorType,
  BookingStatus,
  BookingStatusEvent,
  CreateBookingInput,
} from './booking.types';

type CreateResult = { booking: Booking; replayed: boolean };

/** Idempotency namespace for booking creation. */
const BOOKING_ENDPOINT = 'POST /bookings';
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60_000;
/** Payment hold window before a pending booking expires. */
const HOLD_TTL_MS = 15 * 60_000;
/** Interval between automatic expiry sweeps of unpaid booking holds. */
const EXPIRY_SWEEP_MS = 60_000;
const MAX_NIGHTS = 30;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Demo room ids sent by the local web checkout. They are bridged to the seeded demo
 * room type (prisma/seed.mjs) so bookings persist against real foreign-key rows.
 */
const DEMO_ROOM_IDS = new Set(['room-demo-garden']);
const DEMO_ROOM_LOOKUP = { accommodationSlug: 'son-tra-retreat', name: 'Garden Room' };
/** Read-only fallback so availability never fails before the demo seed has run. */
const DEMO_ROOM_FALLBACK = {
  accommodationId: 'accommodation-demo-001',
  totalUnits: 4,
  basePriceMinor: 1250000,
};

/** Relations always loaded so a Booking row can be mapped to the domain `Booking`. */
const BOOKING_INCLUDE = {
  statusEvents: { orderBy: { createdAt: 'asc' } },
  accommodation: { select: { name: true, slug: true } },
  payments: { where: { status: 'SUCCESS' }, select: { provider: true } },
} satisfies Prisma.BookingInclude;

type BookingRow = Prisma.BookingGetPayload<{ include: typeof BOOKING_INCLUDE }>;
type DbClient = Prisma.TransactionClient;

type ResolvedRoom = {
  /** False when the demo fallback is used because no persisted room matched. */
  persisted: boolean;
  /** Room type id stored on booking items and inventory holds (null for the fallback). */
  persistedRoomTypeId: string | null;
  accommodationId: string;
  totalUnits: number;
  basePriceMinor: number;
  defaultStatus: AvailabilityDay['status'];
  rateByDate: Map<string, number>;
  inventoryByDate: Map<string, { totalUnits: number; status: AvailabilityDay['status'] }>;
};

@Injectable()
export class BookingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BookingService.name);
  private expiryTimer?: NodeJS.Timeout;
  private expiryRunning = false;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly interactions?: InteractionService,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID) return;
    this.expiryTimer = setInterval(() => void this.runExpirySweep(), EXPIRY_SWEEP_MS);
    this.expiryTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.expiryTimer) clearInterval(this.expiryTimer);
    this.expiryTimer = undefined;
  }

  /** One non-overlapping sweep of expired payment holds; errors are logged, never thrown. */
  async runExpirySweep(): Promise<void> {
    if (this.expiryRunning) return;
    this.expiryRunning = true;
    try {
      const count = await this.expirePending();
      if (count > 0) this.logger.log(`Expired ${count} pending booking hold(s).`);
    } catch (error) {
      this.logger.error(`Booking expiry sweep failed: ${(error as Error).message}`);
    } finally {
      this.expiryRunning = false;
    }
  }

  async availability(
    roomTypeId: string,
    checkIn: string,
    checkOut: string,
    roomsRequested = 1
  ): Promise<AvailabilityResponse> {
    const room = await this.resolveRoom(roomTypeId, this.prisma);
    const nights = this.nights(checkIn, checkOut);
    if (roomsRequested < 1) throw new ConflictException('At least one room is required.');
    return this.quote(roomTypeId, room, checkIn, checkOut, roomsRequested, nights, this.prisma);
  }

  async create(input: CreateBookingInput, idempotencyKey: string): Promise<CreateResult> {
    if (!idempotencyKey.trim()) throw new ConflictException('Idempotency-Key is required.');
    const bodyHash = createHash('sha256').update(JSON.stringify(input)).digest('hex');
    const replay = await this.replay(idempotencyKey, bodyHash);
    if (replay) return replay;

    const booking = await this.prisma.$transaction(
      async (tx) => {
        const room = await this.resolveRoom(input.roomTypeId, tx);
        if (!room.persisted)
          throw new ConflictException('Booking inventory is not configured for this room type.');
        const quote = await this.quote(
          input.roomTypeId,
          room,
          input.checkIn,
          input.checkOut,
          input.roomsCount,
          this.nights(input.checkIn, input.checkOut),
          tx
        );
        if (!quote.available) throw new ConflictException('Booking inventory is unavailable.');
        const expiresAt = new Date(Date.now() + HOLD_TTL_MS);
        const created = await tx.booking.create({
          data: {
            id: randomUUID(),
            bookingCode: this.bookingCode(),
            userId: input.userId,
            accommodationId: room.accommodationId,
            status: 'PENDING_PAYMENT',
            checkInDate: this.toDate(input.checkIn),
            checkOutDate: this.toDate(input.checkOut),
            nights: quote.nights,
            adults: input.adults,
            children: input.children,
            roomsCount: input.roomsCount,
            currency: 'VND',
            subtotalMinor: BigInt(quote.subtotal.amountMinor),
            totalMinor: BigInt(quote.subtotal.amountMinor),
            guestName: input.guestName,
            guestEmail: input.guestEmail,
            specialRequest: input.specialRequest ?? null,
            pricingSnapshot: quote as unknown as Prisma.InputJsonValue,
            expiresAt,
            items: { create: this.toItemCreates(room, quote, input) },
            holds: { create: this.toHoldCreates(room, quote, input, expiresAt) },
            statusEvents: {
              create: {
                toStatus: 'PENDING_PAYMENT',
                actorType: 'USER',
                actorId: input.userId,
                reason: 'Booking created',
              },
            },
          },
          include: BOOKING_INCLUDE,
        });
        await tx.idempotencyKey.create({
          data: {
            key: idempotencyKey,
            userId: input.userId,
            endpoint: BOOKING_ENDPOINT,
            requestHash: bodyHash,
            responseBody: { bookingId: created.id },
            expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
          },
        });
        return created;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );
    if (booking.accommodationId) this.interactions?.track(input.userId, 'ACCOMMODATION', booking.accommodationId, 'book');
    return { booking: this.toDomain(booking), replayed: false };
  }

  async expirePending(now = new Date()): Promise<number> {
    const rows = await this.prisma.booking.findMany({
      where: { status: 'PENDING_PAYMENT', expiresAt: { lte: now } },
      include: BOOKING_INCLUDE,
    });
    let count = 0;
    for (const row of rows) {
      await this.transition(row, 'EXPIRED', 'SYSTEM', undefined, 'Payment hold expired');
      count += 1;
    }
    return count;
  }

  async markPaid(
    id: string,
    actorId = 'payment-webhook',
    actorType: BookingActorType = 'WEBHOOK'
  ): Promise<Booking> {
    const booking = await this.load(id);
    return this.transition(booking, 'PAID', actorType, actorId, 'Payment verified');
  }

  async confirm(id: string, actorId = 'system'): Promise<Booking> {
    const booking = await this.load(id);
    await this.ensureCurrent(booking);
    if (booking.status !== 'PAID')
      throw new ConflictException('Only paid bookings can be confirmed.');
    return this.transition(booking, 'CONFIRMED', 'SYSTEM', actorId, 'Booking confirmed');
  }

  async complete(id: string, actorId = 'system'): Promise<Booking> {
    const booking = await this.load(id);
    if (booking.status !== 'CONFIRMED')
      throw new ConflictException('Only confirmed bookings can be completed.');
    return this.transition(booking, 'COMPLETED', 'SYSTEM', actorId, 'Stay completed');
  }

  async requestCancel(id: string, userId: string, reason: string): Promise<Booking> {
    const booking = await this.load(id);
    if (booking.userId !== userId) throw new NotFoundException('Booking not found.');
    if (!['PENDING_PAYMENT', 'PAID', 'CONFIRMED'].includes(booking.status))
      throw new ConflictException('Booking cannot be cancelled in its current state.');
    const trimmed = reason.trim();
    if (booking.status === 'PENDING_PAYMENT' || booking.status === 'PAID')
      return this.transition(booking, 'CANCELLED', 'USER', userId, trimmed, trimmed);
    return this.transition(booking, 'CANCEL_REQUESTED', 'USER', userId, trimmed, trimmed);
  }

  async list(userId: string): Promise<Booking[]> {
    const rows = await this.prisma.booking.findMany({
      where: { userId },
      include: BOOKING_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => this.toDomain(row));
  }

  /** Admin scope: every booking in the system, newest first. */
  async listAll(): Promise<Booking[]> {
    const rows = await this.prisma.booking.findMany({
      include: BOOKING_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => this.toDomain(row));
  }

  /**
   * Partner scope. `partnerUserId` is always the authenticated user id — never a client-supplied
   * `partner_id` — and the filter runs in the query (RBAC §3).
   */
  async listForPartner(partnerUserId: string): Promise<Booking[]> {
    const partner = await this.partnerProfileFor(partnerUserId);
    if (!partner) return [];
    const rows = await this.prisma.booking.findMany({
      where: { accommodation: { partnerId: partner.id } },
      include: BOOKING_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => this.toDomain(row));
  }

  async getForPartner(id: string, partnerUserId: string): Promise<Booking> {
    const partner = await this.partnerProfileFor(partnerUserId);
    if (!partner) throw new NotFoundException('Booking not found.');
    const row = await this.prisma.booking.findFirst({
      where: { id, accommodation: { partnerId: partner.id } },
      include: BOOKING_INCLUDE,
    });
    if (!row) throw new NotFoundException('Booking not found.');
    return this.toDomain(row);
  }

  async get(id: string, userId?: string): Promise<Booking> {
    return this.toDomain(await this.load(id, userId));
  }

  async timeline(id: string, userId?: string): Promise<readonly BookingStatusEvent[]> {
    const row = await this.load(id, userId);
    return row.statusEvents.map((event) => this.toEvent(event));
  }

  // ─── Persistence helpers ───

  /** Returns the stored result for a replay, or null when the key is new/expired. */
  private async replay(idempotencyKey: string, bodyHash: string): Promise<CreateResult | null> {
    const existing = await this.prisma.idempotencyKey.findUnique({
      where: { key_endpoint: { key: idempotencyKey, endpoint: BOOKING_ENDPOINT } },
    });
    if (!existing || existing.expiresAt.getTime() <= Date.now()) return null;
    if ((existing.requestHash ?? '') !== bodyHash)
      throw new ConflictException('Idempotency key was reused with a different body.');
    const stored = (existing.responseBody ?? {}) as unknown as { bookingId?: string };
    if (!stored.bookingId) throw new ConflictException('Idempotency record is incomplete.');
    return { booking: this.toDomain(await this.load(stored.bookingId)), replayed: true };
  }

  private async load(id: string, userId?: string): Promise<BookingRow> {
    const row = await this.prisma.booking.findUnique({ where: { id }, include: BOOKING_INCLUDE });
    if (!row || (userId && row.userId !== userId))
      throw new NotFoundException('Booking not found.');
    return row;
  }

  /** Read-only partner lookup; returns null when the actor has no partner profile. */
  private async partnerProfileFor(userId: string): Promise<{ id: string } | null> {
    if (!UUID_PATTERN.test(userId)) return null;
    return this.prisma.partnerProfile.findUnique({ where: { userId }, select: { id: true } });
  }

  private async ensureCurrent(booking: BookingRow): Promise<void> {
    if (
      booking.status === 'PENDING_PAYMENT' &&
      booking.expiresAt &&
      booking.expiresAt.getTime() <= Date.now()
    ) {
      await this.transition(booking, 'EXPIRED', 'SYSTEM', undefined, 'Payment hold expired');
      throw new ConflictException('Booking payment hold expired.');
    }
  }

  private async transition(
    booking: BookingRow,
    next: BookingStatus,
    actorType: BookingActorType,
    actorId: string | undefined,
    reason: string,
    cancelReason?: string
  ): Promise<Booking> {
    const allowed: Record<BookingStatus, BookingStatus[]> = {
      PENDING_PAYMENT: ['PAID', 'EXPIRED', 'CANCELLED'],
      PAID: ['CONFIRMED', 'CANCELLED'],
      CONFIRMED: ['COMPLETED', 'CANCEL_REQUESTED', 'CANCELLED'],
      COMPLETED: [],
      EXPIRED: [],
      PAYMENT_FAILED: [],
      CANCEL_REQUESTED: ['CANCELLED'],
      CANCELLED: [],
    };
    if (!allowed[booking.status].includes(next))
      throw new ConflictException(`Invalid booking transition ${booking.status} -> ${next}.`);
    const now = new Date();
    const data: Prisma.BookingUpdateInput = {
      status: next,
      cancelReason: cancelReason ?? booking.cancelReason ?? null,
    };
    if (next === 'CONFIRMED') data.confirmedAt = now;
    if (next === 'COMPLETED') data.completedAt = now;
    if (next === 'CANCELLED') data.cancelledAt = now;
    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.booking.update({
        where: { id: booking.id },
        data,
        include: BOOKING_INCLUDE,
      });
      if (['CONFIRMED', 'CANCELLED', 'EXPIRED'].includes(next)) {
        await tx.inventoryHold.updateMany({
          where: { bookingId: booking.id, releasedAt: null },
          data: { releasedAt: now },
        });
      }
      await tx.bookingStatusEvent.create({
        data: {
          bookingId: booking.id,
          fromStatus: booking.status,
          toStatus: next,
          actorType,
          reason,
          ...this.actorFields(actorId),
        },
      });
      return saved;
    });
    const domain = this.toDomain(updated);
    void this.notifyStatus(domain, next);
    return domain;
  }

  /** Fire-and-forget traveller notification; `notify()` swallows its own errors. */
  private async notifyStatus(booking: Booking, status: BookingStatus): Promise<void> {
    if (!this.notifications) return;
    const place = booking.accommodationName ?? 'chỗ ở';
    const copy: Partial<Record<BookingStatus, { title: string; body: string }>> = {
      PAID: { title: 'Đã nhận thanh toán', body: `Đơn ${booking.bookingCode} tại ${place} đã được thanh toán. Đang chờ xác nhận.` },
      CONFIRMED: { title: 'Đặt phòng đã được xác nhận', body: `Đơn ${booking.bookingCode} tại ${place} đã xác nhận. Chúc bạn có chuyến đi vui vẻ!` },
      CANCELLED: { title: 'Đặt phòng đã huỷ', body: `Đơn ${booking.bookingCode} tại ${place} đã được huỷ.` },
      EXPIRED: { title: 'Đơn đặt phòng đã hết hạn giữ chỗ', body: `Đơn ${booking.bookingCode} tại ${place} hết hạn thanh toán, phòng đã được trả lại.` },
    };
    const message = copy[status];
    if (!message) return;
    await this.notifications.notify(booking.userId, {
      type: `booking.${status.toLowerCase()}`,
      title: message.title,
      body: message.body,
      deepLink: `/bookings/${booking.id}`,
      payload: { bookingId: booking.id, status },
    });
  }

  /** `booking_status_events.actor_id` is a uuid column, so free-form actors go to metadata. */
  private actorFields(actorId?: string): {
    actorId: string | null;
    metadata?: Prisma.InputJsonValue;
  } {
    if (!actorId) return { actorId: null };
    if (UUID_PATTERN.test(actorId)) return { actorId };
    return { actorId: null, metadata: { actorRef: actorId } as Prisma.InputJsonValue };
  }

  private async resolveRoom(roomTypeId: string, db: DbClient): Promise<ResolvedRoom> {
    const include = { rates: true, inventory: true } satisfies Prisma.RoomTypeInclude;
    const isUuid = UUID_PATTERN.test(roomTypeId);
    const room =
      isUuid || DEMO_ROOM_IDS.has(roomTypeId)
        ? await db.roomType.findFirst({
            where: isUuid
              ? { id: roomTypeId, deletedAt: null }
              : {
                  deletedAt: null,
                  name: DEMO_ROOM_LOOKUP.name,
                  accommodation: { slug: DEMO_ROOM_LOOKUP.accommodationSlug },
                },
            include,
          })
        : null;
    if (room) {
      return {
        persisted: true,
        persistedRoomTypeId: room.id,
        accommodationId: room.accommodationId,
        totalUnits: room.totalUnits,
        basePriceMinor: Number(room.basePriceMinor),
        defaultStatus: room.status === 'ACTIVE' ? 'OPEN' : 'CLOSED',
        rateByDate: new Map(
          room.rates.map((rate) => [this.dateOnly(rate.stayDate), Number(rate.priceMinor)])
        ),
        inventoryByDate: new Map(
          room.inventory.map((row) => [
            this.dateOnly(row.stayDate),
            { totalUnits: row.totalUnits, status: row.status },
          ])
        ),
      };
    }
    if (
      DEMO_ROOM_IDS.has(roomTypeId) &&
      (process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEMO_DATA === 'true')
    ) {
      return {
        persisted: false,
        persistedRoomTypeId: null,
        accommodationId: DEMO_ROOM_FALLBACK.accommodationId,
        totalUnits: DEMO_ROOM_FALLBACK.totalUnits,
        basePriceMinor: DEMO_ROOM_FALLBACK.basePriceMinor,
        defaultStatus: 'OPEN',
        rateByDate: new Map(),
        inventoryByDate: new Map(),
      };
    }
    throw new NotFoundException('Room type not found.');
  }

  /** Quotes one availability day per stay night, net of persisted bookings and active holds. */
  private async quote(
    roomTypeId: string,
    room: ResolvedRoom,
    checkIn: string,
    checkOut: string,
    roomsRequested: number,
    nights: number,
    db: DbClient
  ): Promise<AvailabilityResponse> {
    const dates = Array.from({ length: nights }, (_, index) => this.addDays(checkIn, index));
    let bookedByDate = new Map<string, number>();
    let heldByDate = new Map<string, number>();
    if (room.persistedRoomTypeId) {
      const stayDates = dates.map((date) => this.toDate(date));
      const [items, holds] = await Promise.all([
        db.bookingItem.findMany({
          where: {
            roomTypeId: room.persistedRoomTypeId,
            stayDate: { in: stayDates },
            booking: { status: { in: ['PAID', 'CONFIRMED'] } },
          },
          select: { stayDate: true, quantity: true },
        }),
        db.inventoryHold.findMany({
          where: {
            roomTypeId: room.persistedRoomTypeId,
            stayDate: { in: stayDates },
            releasedAt: null,
            expiresAt: { gt: new Date() },
          },
          select: { stayDate: true, units: true },
        }),
      ]);
      bookedByDate = this.sumByDate(
        items.map((item) => ({ stayDate: item.stayDate, value: item.quantity }))
      );
      heldByDate = this.sumByDate(
        holds.map((hold) => ({ stayDate: hold.stayDate, value: hold.units }))
      );
    }
    const days: AvailabilityDay[] = dates.map((date) => {
      const inventory = room.inventoryByDate.get(date);
      const totalUnits = inventory?.totalUnits ?? room.totalUnits;
      const bookedUnits = bookedByDate.get(date) ?? 0;
      const heldUnits = heldByDate.get(date) ?? 0;
      return {
        stayDate: date,
        roomTypeId,
        totalUnits,
        bookedUnits,
        heldUnits,
        availableUnits: Math.max(0, totalUnits - bookedUnits - heldUnits),
        price: this.money(room.rateByDate.get(date) ?? room.basePriceMinor),
        status: inventory?.status ?? room.defaultStatus,
      };
    });
    const available = days.every(
      (day) => day.status === 'OPEN' && day.availableUnits >= roomsRequested
    );
    return {
      roomTypeId,
      checkIn,
      checkOut,
      nights,
      roomsRequested,
      days,
      available,
      subtotal: this.money(
        days.reduce((sum, day) => sum + day.price.amountMinor * roomsRequested, 0)
      ),
      generatedAt: new Date().toISOString(),
    };
  }

  private toItemCreates(
    room: ResolvedRoom,
    quote: AvailabilityResponse,
    input: CreateBookingInput
  ): Prisma.BookingItemCreateWithoutBookingInput[] {
    return quote.days.map((day) => ({
      itemType: 'NIGHT',
      roomTypeId: room.persistedRoomTypeId,
      stayDate: this.toDate(day.stayDate),
      quantity: input.roomsCount,
      unitPriceMinor: BigInt(day.price.amountMinor),
      amountMinor: BigInt(day.price.amountMinor * input.roomsCount),
      description: `Night ${day.stayDate}`,
    }));
  }

  private toHoldCreates(
    room: ResolvedRoom,
    quote: AvailabilityResponse,
    input: CreateBookingInput,
    expiresAt: Date
  ): Prisma.InventoryHoldUncheckedCreateWithoutBookingInput[] {
    return quote.days.map((day) => ({
      roomTypeId: room.persistedRoomTypeId as string,
      stayDate: this.toDate(day.stayDate),
      units: input.roomsCount,
      expiresAt,
    }));
  }

  // ─── Mapping helpers ───

  private toDomain(row: BookingRow): Booking {
    const snapshot =
      (row.pricingSnapshot as unknown as AvailabilityResponse | null) ?? this.emptySnapshot(row);
    return {
      id: row.id,
      bookingCode: row.bookingCode,
      userId: row.userId,
      accommodationId: row.accommodationId,
      accommodationName: row.accommodation?.name,
      accommodationSlug: row.accommodation?.slug,
      roomTypeId: snapshot.roomTypeId,
      status: row.status,
      checkInDate: this.dateOnly(row.checkInDate),
      checkOutDate: this.dateOnly(row.checkOutDate),
      nights: row.nights,
      adults: row.adults,
      children: row.children,
      roomsCount: row.roomsCount,
      currency: 'VND',
      subtotalMinor: Number(row.subtotalMinor),
      taxMinor: Number(row.taxMinor),
      feeMinor: Number(row.feeMinor),
      discountMinor: Number(row.discountMinor),
      totalMinor: Number(row.totalMinor),
      guestName: row.guestName ?? '',
      guestEmail: row.guestEmail ?? '',
      specialRequest: row.specialRequest ?? undefined,
      pricingSnapshot: snapshot,
      expiresAt: row.expiresAt?.toISOString() ?? '',
      confirmedAt: row.confirmedAt?.toISOString(),
      completedAt: row.completedAt?.toISOString(),
      cancelledAt: row.cancelledAt?.toISOString(),
      cancelReason: row.cancelReason ?? undefined,
      demoPayment: row.payments?.some((payment) => payment.provider === 'MOCK') ?? false,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private toEvent(row: {
    id: string;
    bookingId: string;
    fromStatus: BookingStatus | null;
    toStatus: BookingStatus;
    actorType: string;
    actorId: string | null;
    reason: string | null;
    metadata: Prisma.JsonValue | null;
    createdAt: Date;
  }): BookingStatusEvent {
    const metadata = (row.metadata ?? {}) as { actorRef?: string };
    return {
      id: row.id,
      bookingId: row.bookingId,
      fromStatus: row.fromStatus ?? undefined,
      toStatus: row.toStatus,
      actorType: row.actorType as BookingActorType,
      actorId: row.actorId ?? metadata.actorRef,
      reason: row.reason ?? undefined,
      occurredAt: row.createdAt.toISOString(),
    };
  }

  private emptySnapshot(row: BookingRow): AvailabilityResponse {
    return {
      roomTypeId: '',
      checkIn: this.dateOnly(row.checkInDate),
      checkOut: this.dateOnly(row.checkOutDate),
      nights: row.nights,
      roomsRequested: row.roomsCount,
      days: [],
      available: false,
      subtotal: this.money(Number(row.subtotalMinor)),
      generatedAt: row.createdAt.toISOString(),
    };
  }

  private sumByDate(rows: { stayDate: Date | null; value: number }[]): Map<string, number> {
    const totals = new Map<string, number>();
    for (const row of rows) {
      if (!row.stayDate) continue;
      const date = this.dateOnly(row.stayDate);
      totals.set(date, (totals.get(date) ?? 0) + row.value);
    }
    return totals;
  }

  private bookingCode(): string {
    return `VVG-${new Date().getUTCFullYear()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  }

  private nights(checkIn: string, checkOut: string): number {
    const start = Date.parse(`${checkIn}T00:00:00Z`);
    const end = Date.parse(`${checkOut}T00:00:00Z`);
    const nights = (end - start) / 86_400_000;
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(checkIn) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(checkOut) ||
      !Number.isInteger(nights) ||
      nights <= 0 ||
      nights > MAX_NIGHTS
    )
      throw new ConflictException('Invalid stay date range.');
    return nights;
  }

  private addDays(date: string, days: number): string {
    const value = this.toDate(date);
    value.setUTCDate(value.getUTCDate() + days);
    return this.dateOnly(value);
  }

  private toDate(date: string): Date {
    return new Date(`${date}T00:00:00.000Z`);
  }

  private dateOnly(value: Date): string {
    return value.toISOString().slice(0, 10);
  }

  private money(amountMinor: number) {
    return {
      amountMinor,
      currency: 'VND' as const,
      formatted: new Intl.NumberFormat('vi-VN').format(amountMinor) + ' ₫',
    };
  }
}
