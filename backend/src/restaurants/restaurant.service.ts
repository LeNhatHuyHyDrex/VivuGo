import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { NotificationService } from '../notifications/notification.service';
import { InteractionService } from '../interactions/interaction.service';
import { Prisma } from '@prisma/client';
import { randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';

/**
 * Partner restaurants and table reservations (D-2026-10-12-RESTAURANT).
 *
 * A partner creates a restaurant (DRAFT), adds photos and reservation slots, then submits it.
 * An admin approves it → it becomes ACTIVE in the catalog and, while reservations are enabled,
 * travellers can request a table for a date/slot. The partner confirms or declines each request;
 * no payment is taken. Capacity is counted per slot in guests (seatsPerSlot), and the count +
 * insert run under a transaction-scoped advisory lock so two guests cannot overbook a slot.
 */

export type PartnerStatus = 'DRAFT' | 'PENDING_REVIEW' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED';
export type ReservationStatus = 'PENDING' | 'CONFIRMED' | 'DECLINED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW';

export interface ReservationSettings {
  enabled: boolean;
  slots: string[];
  seatsPerSlot: number;
  maxPartySize: number;
  daysAhead: number;
  minNoticeHours: number;
}

export const DEFAULT_SETTINGS: ReservationSettings = {
  enabled: true,
  slots: ['11:00', '11:30', '12:00', '12:30', '18:00', '18:30', '19:00', '19:30', '20:00'],
  seatsPerSlot: 30,
  maxPartySize: 10,
  daysAhead: 30,
  minNoticeHours: 2,
};

/** Reservations that hold seats in a slot. */
const HOLDING: ReservationStatus[] = ['PENDING', 'CONFIRMED'];
const VN_OFFSET_MS = 7 * 3_600_000;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);
const int = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export function normalizeSettings(raw: unknown): ReservationSettings {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const slots = Array.isArray(input.slots)
    ? [...new Set(input.slots.map((s) => String(s).trim()).filter((s) => TIME.test(s)))].sort().slice(0, 48)
    : DEFAULT_SETTINGS.slots;
  return {
    enabled: input.enabled === undefined ? DEFAULT_SETTINGS.enabled : Boolean(input.enabled),
    slots,
    seatsPerSlot: int(input.seatsPerSlot, 1, 2000, DEFAULT_SETTINGS.seatsPerSlot),
    maxPartySize: int(input.maxPartySize, 1, 100, DEFAULT_SETTINGS.maxPartySize),
    daysAhead: int(input.daysAhead, 1, 180, DEFAULT_SETTINGS.daysAhead),
    minNoticeHours: int(input.minNoticeHours, 0, 72, DEFAULT_SETTINGS.minNoticeHours),
  };
}

/** Today's date in Vietnam as YYYY-MM-DD. */
export function vnToday(now = Date.now()): string {
  return new Date(now + VN_OFFSET_MS).toISOString().slice(0, 10);
}

/** Epoch ms of a Vietnam-local date + HH:MM. */
export function vnInstant(date: string, time: string): number {
  return new Date(`${date}T${time}:00.000Z`).getTime() - VN_OFFSET_MS;
}

type RestaurantRow = Prisma.RestaurantGetPayload<Record<string, never>>;

@Injectable()
export class RestaurantService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly interactions?: InteractionService,
  ) {}

  // ─── Partner: restaurant profile ───

  async listMine(userId: string) {
    const partner = await this.partnerFor(userId);
    if (!partner) return [];
    const rows = await this.prisma.restaurant.findMany({ where: { partnerId: partner.id, deletedAt: null }, orderBy: { createdAt: 'desc' } });
    const [media, pending] = await Promise.all([
      this.mediaSummary(rows.map((r) => r.id)),
      rows.length
        ? this.prisma.tableReservation.groupBy({ by: ['restaurantId'], where: { restaurantId: { in: rows.map((r) => r.id) }, status: 'PENDING' }, _count: { _all: true } })
        : Promise.resolve([] as Array<{ restaurantId: string; _count: { _all: number } }>),
    ]);
    const pendingBy = new Map(pending.map((p) => [p.restaurantId, p._count._all]));
    return rows.map((r) => ({ ...this.toView(r), photos: media.get(r.id)?.count ?? 0, coverUrl: media.get(r.id)?.cover, pendingReservations: pendingBy.get(r.id) ?? 0 }));
  }

  async getMine(id: string, userId: string) {
    const row = await this.loadOwned(id, userId);
    const media = await this.mediaSummary([id]);
    return { ...this.toView(row), photos: media.get(id)?.count ?? 0, coverUrl: media.get(id)?.cover, checks: await this.checks(row) };
  }

  async create(userId: string, body: Record<string, unknown>) {
    const partner = await this.partnerFor(userId);
    if (!partner) throw new ForbiddenException('Bạn cần là đối tác để đăng nhà hàng.');
    const data = this.profilePatch(body);
    if (!data.name || data.name.length < 3) throw new BadRequestException('Tên nhà hàng cần ít nhất 3 ký tự.');
    if (!data.city || !data.addressLine) throw new BadRequestException('Cần thành phố và địa chỉ.');
    const id = randomUUID();
    const row = await this.prisma.restaurant.create({
      data: {
        id,
        source: 'VIVUGO',
        slug: this.slug(data.name, id),
        name: data.name,
        description: data.description ?? null,
        cuisineTypes: data.cuisineTypes ?? [],
        priceRange: data.priceRange ?? null,
        addressLine: data.addressLine,
        city: data.city,
        phone: data.phone ?? null,
        openingHours: data.openingHours ?? Prisma.JsonNull,
        lat: data.lat,
        lng: data.lng,
        partnerId: partner.id,
        partnerStatus: 'DRAFT',
        status: 'INACTIVE',
        freshness: 'FRESH',
        reservationSettings: DEFAULT_SETTINGS as unknown as Prisma.InputJsonValue,
      },
    });
    if (data.lat !== undefined && data.lng !== undefined) await this.setLocation(id, data.lat, data.lng);
    return this.toView(row);
  }

  async update(id: string, userId: string, body: Record<string, unknown>) {
    const row = await this.loadOwned(id, userId);
    if (row.partnerStatus === 'PENDING_REVIEW') throw new ConflictException('Nhà hàng đang chờ duyệt, chưa sửa được thông tin.');
    const patch = this.profilePatch(body);
    const data: Prisma.RestaurantUpdateInput = {};
    if (patch.name && patch.name.length >= 3) data.name = patch.name;
    if (patch.description !== undefined) data.description = patch.description;
    if (patch.cuisineTypes) data.cuisineTypes = patch.cuisineTypes;
    if (patch.priceRange !== undefined) data.priceRange = patch.priceRange;
    if (patch.addressLine) data.addressLine = patch.addressLine;
    if (patch.city) data.city = patch.city;
    if (patch.phone !== undefined) data.phone = patch.phone;
    if (patch.openingHours !== undefined) data.openingHours = patch.openingHours;
    if (patch.lat !== undefined && patch.lng !== undefined) {
      data.lat = patch.lat;
      data.lng = patch.lng;
    }
    if (body.reservationSettings !== undefined) {
      data.reservationSettings = normalizeSettings(body.reservationSettings) as unknown as Prisma.InputJsonValue;
    }
    const identityChanged =
      (data.name !== undefined && data.name !== row.name) ||
      (data.city !== undefined && data.city !== row.city) ||
      (data.addressLine !== undefined && data.addressLine !== row.addressLine);
    if (row.partnerStatus === 'ACTIVE' && identityChanged) {
      Object.assign(data, { partnerStatus: 'PENDING_REVIEW', status: 'INACTIVE', reviewReason: 'Đối tác đổi tên/địa chỉ — cần duyệt lại.' });
    }
    const updated = await this.prisma.restaurant.update({ where: { id }, data });
    if (patch.lat !== undefined && patch.lng !== undefined) await this.setLocation(id, patch.lat, patch.lng);
    return this.toView(updated);
  }

  async submit(id: string, userId: string) {
    const row = await this.loadOwned(id, userId);
    const partner = await this.prisma.partnerProfile.findUnique({ where: { userId }, select: { status: true } });
    if (partner?.status !== 'ACTIVE') throw new ConflictException('Tài khoản đối tác chưa được duyệt.');
    if (row.partnerStatus === 'ACTIVE' || row.partnerStatus === 'PENDING_REVIEW') throw new ConflictException('Nhà hàng đang được duyệt hoặc đã hoạt động.');
    const failed = (await this.checks(row)).filter((c) => !c.passed && c.key !== 'APPROVED_PHOTO');
    if (failed.length) throw new ConflictException(`Chưa đủ điều kiện gửi duyệt: ${failed.map((c) => c.label).join(', ')}.`);
    return this.toView(await this.prisma.restaurant.update({ where: { id }, data: { partnerStatus: 'PENDING_REVIEW', reviewReason: null } }));
  }

  // ─── Partner: reservation inbox ───

  async partnerReservations(userId: string, filter: { status?: string; restaurantId?: string; from?: string }) {
    const partner = await this.partnerFor(userId);
    if (!partner) return [];
    const rows = await this.prisma.tableReservation.findMany({
      where: {
        restaurant: { partnerId: partner.id },
        ...(filter.restaurantId ? { restaurantId: filter.restaurantId } : {}),
        ...(filter.status ? { status: filter.status } : {}),
        ...(filter.from && /^\d{4}-\d{2}-\d{2}$/.test(filter.from) ? { reserveDate: { gte: new Date(`${filter.from}T00:00:00Z`) } } : {}),
      },
      include: { restaurant: { select: { name: true } } },
      orderBy: [{ reserveDate: 'asc' }, { slotTime: 'asc' }],
      take: 500,
    });
    return rows.map((r) => this.toReservation(r));
  }

  async decideReservation(id: string, userId: string, action: 'CONFIRM' | 'DECLINE' | 'COMPLETE' | 'NO_SHOW', note?: string) {
    const partner = await this.partnerFor(userId);
    const row = await this.prisma.tableReservation.findFirst({ where: { id, restaurant: { partnerId: partner?.id ?? '00000000-0000-0000-0000-000000000000' } }, include: { restaurant: { select: { name: true } } } });
    if (!row || !partner) throw new NotFoundException('Không tìm thấy đơn đặt bàn.');
    const next: Record<typeof action, { from: ReservationStatus[]; to: ReservationStatus }> = {
      CONFIRM: { from: ['PENDING'], to: 'CONFIRMED' },
      DECLINE: { from: ['PENDING', 'CONFIRMED'], to: 'DECLINED' },
      COMPLETE: { from: ['CONFIRMED'], to: 'COMPLETED' },
      NO_SHOW: { from: ['CONFIRMED'], to: 'NO_SHOW' },
    };
    const rule = next[action];
    if (!rule) throw new BadRequestException('Thao tác không hợp lệ.');
    if (!rule.from.includes(row.status as ReservationStatus)) throw new ConflictException('Đơn đặt bàn không còn ở trạng thái phù hợp.');
    if (action === 'DECLINE' && (note?.trim().length ?? 0) < 5) throw new BadRequestException('Hãy ghi lý do từ chối để khách biết.');
    const updated = await this.prisma.tableReservation.update({
      where: { id },
      data: { status: rule.to, partnerNote: note?.trim().slice(0, 500) || row.partnerNote, decidedAt: new Date() },
      include: { restaurant: { select: { name: true } } },
    });
    void this.notifyDecision(updated, rule.to, note);
    return this.toReservation(updated);
  }

  /** Tells the traveller what the restaurant decided (fire-and-forget; never fails the decision). */
  private async notifyDecision(
    row: { id: string; code: string; userId: string; reserveDate: Date; slotTime: string; restaurant: { name: string } },
    status: ReservationStatus,
    note?: string,
  ): Promise<void> {
    if (!this.notifications) return;
    const when = `${row.slotTime} ngày ${row.reserveDate.toISOString().slice(0, 10).split('-').reverse().join('/')}`;
    const copy: Partial<Record<ReservationStatus, { title: string; body: string }>> = {
      CONFIRMED: { title: 'Nhà hàng đã xác nhận bàn', body: `${row.restaurant.name} xác nhận bàn ${row.code} lúc ${when}.` },
      DECLINED: { title: 'Nhà hàng không nhận được bàn', body: `${row.restaurant.name} không thể nhận bàn ${row.code}.${note?.trim() ? ` Lý do: ${note.trim()}` : ''}` },
    };
    const message = copy[status];
    if (!message) return;
    await this.notifications.notify(row.userId, {
      type: `reservation.${status.toLowerCase()}`,
      title: message.title,
      body: message.body,
      deepLink: '/reservations',
      payload: { reservationId: row.id, status },
    });
  }

  // ─── Public / traveller ───

  async availability(idOrSlug: string, date: string) {
    const row = await this.loadBookable(idOrSlug);
    const settings = normalizeSettings(row.reservationSettings);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequestException('Ngày không hợp lệ.');
    const taken = await this.prisma.tableReservation.groupBy({
      by: ['slotTime'],
      where: { restaurantId: row.id, reserveDate: new Date(`${date}T00:00:00Z`), status: { in: HOLDING } },
      _sum: { partySize: true },
    });
    const takenBy = new Map(taken.map((t) => [t.slotTime, t._sum.partySize ?? 0]));
    const earliest = Date.now() + settings.minNoticeHours * 3_600_000;
    const inWindow = this.inWindow(date, settings);
    return {
      restaurantId: row.id,
      name: row.name,
      date,
      maxPartySize: settings.maxPartySize,
      daysAhead: settings.daysAhead,
      slots: settings.slots.map((time) => {
        const remaining = Math.max(0, settings.seatsPerSlot - (takenBy.get(time) ?? 0));
        const open = inWindow && vnInstant(date, time) >= earliest;
        return { time, remaining: open ? remaining : 0, available: open && remaining > 0 };
      }),
    };
  }

  async reserve(idOrSlug: string, userId: string, body: Record<string, unknown>) {
    const row = await this.loadBookable(idOrSlug);
    const settings = normalizeSettings(row.reservationSettings);
    const date = str(body.date, 10) ?? '';
    const time = str(body.time, 5) ?? '';
    const partySize = Math.trunc(Number(body.partySize));
    const guestName = str(body.guestName, 120) ?? '';
    const guestPhone = (str(body.guestPhone, 20) ?? '').replace(/[^\d+]/g, '');
    const note = str(body.note, 500) || null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !settings.slots.includes(time)) throw new BadRequestException('Hãy chọn ngày và khung giờ hợp lệ.');
    if (!Number.isFinite(partySize) || partySize < 1 || partySize > settings.maxPartySize) throw new BadRequestException(`Số khách từ 1 đến ${settings.maxPartySize}.`);
    if (guestName.length < 2) throw new BadRequestException('Hãy nhập tên người đặt.');
    if (!/^\+?\d{9,15}$/.test(guestPhone)) throw new BadRequestException('Số điện thoại không hợp lệ.');
    if (!this.inWindow(date, settings) || vnInstant(date, time) < Date.now() + settings.minNoticeHours * 3_600_000) {
      throw new ConflictException(`Khung giờ này không còn nhận đặt (cần đặt trước ít nhất ${settings.minNoticeHours} giờ, tối đa ${settings.daysAhead} ngày).`);
    }
    const reserveDate = new Date(`${date}T00:00:00Z`);
    const created = await this.prisma.$transaction(async (tx) => {
      // Serialise bookings for the same restaurant/slot so the capacity check cannot race.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${row.id}|${date}|${time}`}))`;
      const sum = await tx.tableReservation.aggregate({
        where: { restaurantId: row.id, reserveDate, slotTime: time, status: { in: HOLDING } },
        _sum: { partySize: true },
      });
      if ((sum._sum.partySize ?? 0) + partySize > settings.seatsPerSlot) throw new ConflictException('Khung giờ này đã kín chỗ, hãy chọn giờ khác.');
      const duplicate = await tx.tableReservation.findFirst({ where: { restaurantId: row.id, userId, reserveDate, slotTime: time, status: { in: HOLDING } }, select: { id: true } });
      if (duplicate) throw new ConflictException('Bạn đã có một yêu cầu đặt bàn ở khung giờ này.');
      return tx.tableReservation.create({
        data: { code: this.code(), restaurantId: row.id, userId, reserveDate, slotTime: time, partySize, guestName, guestPhone, note, status: 'PENDING' },
        include: { restaurant: { select: { name: true } } },
      });
    });
    this.interactions?.track(userId, 'RESTAURANT', row.id, 'reserve');
    return this.toReservation(created);
  }

  async myReservations(userId: string) {
    const rows = await this.prisma.tableReservation.findMany({
      where: { userId },
      include: { restaurant: { select: { name: true, slug: true, addressLine: true, city: true, phone: true } } },
      orderBy: [{ reserveDate: 'desc' }, { slotTime: 'desc' }],
      take: 100,
    });
    return rows.map((r) => ({ ...this.toReservation(r), restaurantSlug: r.restaurant.slug, restaurantAddress: [r.restaurant.addressLine, r.restaurant.city].filter(Boolean).join(', '), restaurantPhone: r.restaurant.phone }));
  }

  async cancelMine(id: string, userId: string) {
    const row = await this.prisma.tableReservation.findFirst({ where: { id, userId }, include: { restaurant: { select: { name: true } } } });
    if (!row) throw new NotFoundException('Không tìm thấy đơn đặt bàn.');
    if (!HOLDING.includes(row.status as ReservationStatus)) throw new ConflictException('Đơn này không còn huỷ được.');
    if (vnInstant(row.reserveDate.toISOString().slice(0, 10), row.slotTime) < Date.now()) throw new ConflictException('Đã qua giờ đặt bàn.');
    const updated = await this.prisma.tableReservation.update({ where: { id }, data: { status: 'CANCELLED', decidedAt: new Date() }, include: { restaurant: { select: { name: true } } } });
    return this.toReservation(updated);
  }

  // ─── Admin ───

  async adminList(status?: string, q?: string) {
    const rows = await this.prisma.restaurant.findMany({
      where: {
        partnerId: { not: null },
        deletedAt: null,
        ...(status ? { partnerStatus: status } : {}),
        ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { city: { contains: q, mode: 'insensitive' } }] } : {}),
      },
      include: { partner: { select: { businessName: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 300,
    });
    const [media, counts] = await Promise.all([
      this.mediaSummary(rows.map((r) => r.id)),
      this.prisma.restaurant.groupBy({ by: ['partnerStatus'], where: { partnerId: { not: null }, deletedAt: null }, _count: { _all: true } }),
    ]);
    return {
      data: rows.map((r) => ({ ...this.toView(r), partnerName: r.partner?.businessName ?? null, photos: media.get(r.id)?.count ?? 0, coverUrl: media.get(r.id)?.cover })),
      counts: Object.fromEntries(counts.map((c) => [c.partnerStatus ?? 'NONE', c._count._all])),
    };
  }

  async adminDetail(id: string) {
    const row = await this.prisma.restaurant.findFirst({ where: { id, partnerId: { not: null }, deletedAt: null }, include: { partner: { select: { businessName: true, status: true } } } });
    if (!row) throw new NotFoundException('Không tìm thấy nhà hàng.');
    const media = await this.prisma.mediaAsset.findMany({
      where: { ownerType: 'RESTAURANT', ownerId: id, deletedAt: null },
      orderBy: [{ isCover: 'desc' }, { sortOrder: 'asc' }],
      select: { id: true, secureUrl: true, moderationState: true, isCover: true },
    });
    return {
      ...this.toView(row),
      partnerName: row.partner?.businessName ?? null,
      media: media.map((m) => ({ id: m.id, url: m.secureUrl, moderationState: m.moderationState, isCover: m.isCover })),
      checks: await this.checks(row),
    };
  }

  async adminDecide(id: string, action: 'APPROVE' | 'REJECT' | 'SUSPEND' | 'REOPEN', reason?: string) {
    const row = await this.prisma.restaurant.findFirst({ where: { id, partnerId: { not: null }, deletedAt: null } });
    if (!row) throw new NotFoundException('Không tìm thấy nhà hàng.');
    const why = reason?.trim().slice(0, 1000) || null;
    if ((action === 'REJECT' || action === 'SUSPEND') && !why) throw new BadRequestException('Hãy ghi lý do để đối tác biết cần sửa gì.');
    if (action === 'APPROVE') {
      const failed = (await this.checks(row)).filter((c) => !c.passed);
      if (failed.length) throw new ConflictException(`Chưa duyệt được: ${failed.map((c) => c.label).join(', ')}.`);
      await this.prisma.restaurant.update({ where: { id }, data: { partnerStatus: 'ACTIVE', status: 'ACTIVE', freshness: 'FRESH', sourceFetchedAt: new Date(), reviewReason: why } });
    } else if (action === 'REJECT') {
      await this.prisma.restaurant.update({ where: { id }, data: { partnerStatus: 'REJECTED', status: 'INACTIVE', reviewReason: why } });
    } else if (action === 'SUSPEND') {
      await this.prisma.restaurant.update({ where: { id }, data: { partnerStatus: 'SUSPENDED', status: 'INACTIVE', reviewReason: why } });
    } else {
      await this.prisma.restaurant.update({ where: { id }, data: { partnerStatus: 'DRAFT', status: 'INACTIVE', reviewReason: why } });
    }
    return this.adminDetail(id);
  }

  async adminReservations(status?: string) {
    const rows = await this.prisma.tableReservation.findMany({
      where: status ? { status } : {},
      include: { restaurant: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    return rows.map((r) => this.toReservation(r));
  }

  // ─── Helpers ───

  private async checks(row: RestaurantRow) {
    const [partner, approved, total] = await Promise.all([
      row.partnerId ? this.prisma.partnerProfile.findUnique({ where: { id: row.partnerId }, select: { status: true } }) : Promise.resolve(null),
      this.prisma.mediaAsset.count({ where: { ownerType: 'RESTAURANT', ownerId: row.id, deletedAt: null, moderationState: { in: ['APPROVED', 'NONE'] } } }),
      this.prisma.mediaAsset.count({ where: { ownerType: 'RESTAURANT', ownerId: row.id, deletedAt: null } }),
    ]);
    const settings = normalizeSettings(row.reservationSettings);
    return [
      { key: 'PARTNER', label: 'Đối tác đã được duyệt', passed: partner?.status === 'ACTIVE' },
      { key: 'PROFILE', label: 'Hồ sơ đầy đủ (tên, mô tả, địa chỉ, SĐT)', passed: Boolean(row.name && (row.description?.length ?? 0) >= 20 && row.addressLine && row.city && row.phone) },
      { key: 'PHOTO', label: 'Có ảnh nhà hàng', passed: total > 0 },
      { key: 'APPROVED_PHOTO', label: 'Có ảnh đã được duyệt', passed: approved > 0 },
      { key: 'SLOTS', label: 'Có khung giờ nhận đặt bàn', passed: settings.slots.length > 0 && settings.seatsPerSlot > 0 },
    ];
  }

  private inWindow(date: string, settings: ReservationSettings) {
    const today = vnToday();
    const last = new Date(new Date(`${today}T00:00:00Z`).getTime() + settings.daysAhead * 86_400_000).toISOString().slice(0, 10);
    return date >= today && date <= last;
  }

  private async loadBookable(idOrSlug: string) {
    const isUuid = /^[0-9a-f-]{36}$/i.test(idOrSlug);
    const row = await this.prisma.restaurant.findFirst({ where: { ...(isUuid ? { id: idOrSlug } : { slug: idOrSlug }), deletedAt: null } });
    if (!row || row.partnerStatus !== 'ACTIVE' || row.status !== 'ACTIVE' || !normalizeSettings(row.reservationSettings).enabled) {
      throw new NotFoundException('Nhà hàng này chưa nhận đặt bàn qua VivuGo.');
    }
    return row;
  }

  private async loadOwned(id: string, userId: string) {
    const partner = await this.partnerFor(userId);
    const row = partner ? await this.prisma.restaurant.findFirst({ where: { id, partnerId: partner.id, deletedAt: null } }) : null;
    if (!row) throw new NotFoundException('Không tìm thấy nhà hàng.');
    return row;
  }

  private partnerFor(userId: string) {
    if (!/^[0-9a-f-]{36}$/i.test(userId)) return Promise.resolve(null);
    return this.prisma.partnerProfile.findUnique({ where: { userId }, select: { id: true, status: true } });
  }

  private async mediaSummary(ids: string[]) {
    const out = new Map<string, { count: number; cover?: string }>();
    if (!ids.length) return out;
    const rows = await this.prisma.mediaAsset.findMany({
      where: { ownerType: 'RESTAURANT', ownerId: { in: ids }, deletedAt: null },
      select: { ownerId: true, secureUrl: true },
      orderBy: [{ isCover: 'desc' }, { sortOrder: 'asc' }],
    });
    for (const m of rows) {
      const cur = out.get(m.ownerId) ?? { count: 0 };
      out.set(m.ownerId, { count: cur.count + 1, cover: cur.cover ?? m.secureUrl });
    }
    return out;
  }

  private profilePatch(body: Record<string, unknown>) {
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    const coords = body.lat !== undefined && body.lng !== undefined && body.lat !== '' && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
    const opening = str(body.openingHours, 300);
    return {
      name: str(body.name, 160),
      description: str(body.description, 4000),
      cuisineTypes: Array.isArray(body.cuisineTypes) ? body.cuisineTypes.map((c) => String(c).trim().slice(0, 40)).filter(Boolean).slice(0, 12) : undefined,
      priceRange: str(body.priceRange, 40),
      addressLine: str(body.address, 240),
      city: str(body.city, 80),
      phone: body.phone === undefined ? undefined : (str(body.phone, 20) ?? '').replace(/[^\d+]/g, '') || null,
      openingHours: opening === undefined ? undefined : ({ text: opening } as Prisma.InputJsonValue),
      lat: coords ? lat : undefined,
      lng: coords ? lng : undefined,
    };
  }

  private async setLocation(id: string, lat: number, lng: number) {
    await this.prisma.$executeRaw`UPDATE restaurants SET location = ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography WHERE id = ${id}::uuid`;
  }

  private slug(name: string, id: string) {
    const base = name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/gi, 'd')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60);
    return `${base || 'nha-hang'}-${id.slice(0, 8)}`;
  }

  private code() {
    return `TB${randomBytes(4).toString('hex').toUpperCase().slice(0, 7)}`;
  }

  private toView(r: RestaurantRow) {
    const opening = r.openingHours as { text?: string } | null;
    return {
      id: r.id,
      slug: r.slug,
      name: r.name,
      description: r.description ?? '',
      cuisineTypes: r.cuisineTypes,
      priceRange: r.priceRange ?? '',
      address: r.addressLine ?? '',
      city: r.city ?? '',
      phone: r.phone ?? '',
      openingHours: opening?.text ?? '',
      lat: r.lat === null ? undefined : Number(r.lat),
      lng: r.lng === null ? undefined : Number(r.lng),
      status: (r.partnerStatus ?? 'DRAFT') as PartnerStatus,
      reviewReason: r.reviewReason,
      reservationSettings: normalizeSettings(r.reservationSettings),
      updatedAt: r.updatedAt.toISOString(),
    };
  }

  private toReservation(r: Prisma.TableReservationGetPayload<{ include: { restaurant: { select: { name: true } } } }>) {
    return {
      id: r.id,
      code: r.code,
      restaurantId: r.restaurantId,
      restaurantName: r.restaurant.name,
      date: r.reserveDate.toISOString().slice(0, 10),
      time: r.slotTime,
      partySize: r.partySize,
      guestName: r.guestName,
      guestPhone: r.guestPhone,
      note: r.note,
      status: r.status as ReservationStatus,
      partnerNote: r.partnerNote,
      createdAt: r.createdAt.toISOString(),
      decidedAt: r.decidedAt?.toISOString() ?? null,
    };
  }
}
