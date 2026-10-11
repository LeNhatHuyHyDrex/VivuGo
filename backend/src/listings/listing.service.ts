import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import {
  ListingPolicy,
  ListingProfile,
  ListingStatus,
  ReadinessResult,
  RoomInventory,
  RoomRate,
  RoomType,
} from './listing.types';

type ListingInput = {
  partnerUserId: string;
  name: string;
  description: string;
  city: string;
  address: string;
  mediaCount?: number;
  amenities?: string[];
  /** Hotel, homestay, villa… (defaults to HOTEL). */
  type?: string;
  lat?: number;
  lng?: number;
};
type RoomInput = Omit<RoomType, 'id' | 'archived'>;
type RateInput = Omit<RoomRate, 'id'>;
type InventoryInput = Omit<RoomInventory, 'id' | 'version' | 'bookedUnits' | 'heldUnits'> & {
  bookedUnits?: number;
  heldUnits?: number;
  version?: number;
};
type PolicyInput = Omit<ListingPolicy, 'id'>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** `accommodations.type` is required but has no domain counterpart yet. */
const DEFAULT_ACCOMMODATION_TYPE = 'HOTEL';
const ACCOMMODATION_TYPES = ['HOTEL', 'HOMESTAY', 'VILLA', 'RESORT', 'HOSTEL', 'APARTMENT', 'GUESTHOUSE'] as const;

/** Relations always loaded so an accommodation row can be mapped to `ListingProfile`. */
const LISTING_INCLUDE = {
  partner: { select: { userId: true } },
} satisfies Prisma.AccommodationInclude;

type ListingRow = Prisma.AccommodationGetPayload<{ include: typeof LISTING_INCLUDE }>;
type DbListingStatus = ListingRow['status'];
type DbVerificationStatus = ListingRow['verificationStatus'];
type RoomTypeRow = Prisma.RoomTypeGetPayload<Record<string, never>>;

const DB_TO_DOMAIN_LISTING_STATUS: Record<DbListingStatus, ListingStatus> = {
  DRAFT: 'DRAFT',
  PENDING_REVIEW: 'PENDING_REVIEW',
  ACTIVE: 'ACTIVE',
  SUSPENDED: 'SUSPENDED',
  // No domain equivalent for these terminal states; surface them as suspended.
  // The partner must see a rejection as such, with the admin's reason from the review trail.
  REJECTED: 'REJECTED',
  ARCHIVED: 'SUSPENDED',
};
const DB_TO_DOMAIN_VERIFICATION: Record<
  DbVerificationStatus,
  ListingProfile['verificationStatus']
> = {
  UNVERIFIED: 'UNVERIFIED',
  PENDING: 'PENDING',
  VERIFIED: 'VERIFIED',
  REJECTED: 'UNVERIFIED',
};
const DOMAIN_TO_DB_VERIFICATION: Record<
  ListingProfile['verificationStatus'],
  DbVerificationStatus
> = {
  UNVERIFIED: 'UNVERIFIED',
  PENDING: 'PENDING',
  VERIFIED: 'VERIFIED',
};

@Injectable()
export class ListingService {
  constructor(private readonly prisma: PrismaService) {}

  async createListing(input: ListingInput): Promise<ListingProfile> {
    if (
      !input.partnerUserId.trim() ||
      !input.name.trim() ||
      !input.city.trim() ||
      !input.address.trim()
    )
      throw new ConflictException('Listing profile is incomplete.');
    const partner = await this.resolvePartner(input.partnerUserId);
    const id = randomUUID();
    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.accommodation.create({
        data: {
          id,
          slug: this.slug(input.name),
          name: input.name.trim(),
          description: input.description.trim(),
          city: input.city.trim(),
          addressLine: input.address.trim(),
          type: (ACCOMMODATION_TYPES as readonly string[]).includes(String(input.type ?? '').toUpperCase())
            ? (String(input.type).toUpperCase() as (typeof ACCOMMODATION_TYPES)[number])
            : DEFAULT_ACCOMMODATION_TYPE,
          ...(Number.isFinite(input.lat) && Number.isFinite(input.lng) && Math.abs(input.lat!) <= 90 && Math.abs(input.lng!) <= 180
            ? { lat: input.lat, lng: input.lng }
            : {}),
          partnerId: partner.id,
          // Verification is an admin decision only — a partner can never self-verify a listing.
          verificationStatus: DOMAIN_TO_DB_VERIFICATION.PENDING,
          status: 'DRAFT',
          amenities: input.amenities ?? [],
        },
        include: LISTING_INCLUDE,
      });
      return row;
    });
    return this.toListing(created, await this.mediaCount(id));
  }

  async getListing(id: string, partnerUserId?: string): Promise<ListingProfile> {
    const row = await this.loadListing(id, partnerUserId);
    return this.toListing(row, await this.mediaCount(id));
  }

  /**
   * Partner scope: every accommodation owned by the authenticated partner.
   * `partnerUserId` is the authenticated user id — the partner filter is derived from it and
   * applied in the query, never taken from a client-supplied `partner_id` (RBAC §3).
   */
  async listListings(partnerUserId: string): Promise<ListingProfile[]> {
    const partner = await this.partnerProfileFor(partnerUserId);
    if (!partner) return [];
    const rows = await this.prisma.accommodation.findMany({
      where: { partnerId: partner.id, deletedAt: null },
      include: LISTING_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    const media = rows.length
      ? await this.prisma.mediaAsset.findMany({
          where: { ownerType: 'ACCOMMODATION', ownerId: { in: rows.map((r) => r.id) }, deletedAt: null },
          select: { ownerId: true, secureUrl: true, isCover: true, sortOrder: true },
          orderBy: [{ isCover: 'desc' }, { sortOrder: 'asc' }],
        })
      : [];
    const cover = new Map<string, string>();
    const counts = new Map<string, number>();
    for (const m of media) {
      if (!cover.has(m.ownerId)) cover.set(m.ownerId, m.secureUrl);
      counts.set(m.ownerId, (counts.get(m.ownerId) ?? 0) + 1);
    }
    return rows.map((row) => ({ ...this.toListing(row, counts.get(row.id) ?? 0), coverUrl: cover.get(row.id) }));
  }

  async listRoomTypes(listingId: string, partnerUserId: string): Promise<RoomType[]> {
    await this.loadListing(listingId, partnerUserId);
    const rows = await this.prisma.roomType.findMany({
      where: { accommodationId: listingId, status: 'ACTIVE', deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => this.toRoomType(row));
  }

  async createRoomType(input: RoomInput, partnerUserId: string): Promise<RoomType> {
    await this.loadListing(input.listingId, partnerUserId);
    if (input.maxOccupancy <= 0 || input.totalUnits < 0 || input.maxAdults <= 0)
      throw new ConflictException('Room capacity and units must be valid.');
    const row = await this.prisma.roomType.create({
      data: {
        accommodationId: input.listingId,
        name: input.name,
        description: input.description,
        maxOccupancy: input.maxOccupancy,
        maxAdults: input.maxAdults,
        maxChildren: input.maxChildren,
        totalUnits: input.totalUnits,
        basePriceMinor: BigInt(Math.max(0, Math.trunc(Number(input.basePriceMinor) || 0))),
        currency: 'VND',
        status: 'ACTIVE',
      },
    });
    return this.toRoomType(row);
  }

  async updateRoomType(
    id: string,
    partnerUserId: string,
    patch: Partial<
      Pick<
        RoomType,
        'name' | 'description' | 'maxOccupancy' | 'maxAdults' | 'maxChildren' | 'totalUnits'
      >
    >
  ): Promise<RoomType> {
    const room = await this.prisma.roomType.findFirst({ where: { id, deletedAt: null } });
    if (!room) throw new NotFoundException('Room type not found.');
    await this.loadListing(room.accommodationId, partnerUserId);
    const maxOccupancy = patch.maxOccupancy ?? room.maxOccupancy;
    const totalUnits = patch.totalUnits ?? room.totalUnits;
    if (maxOccupancy <= 0 || totalUnits < 0)
      throw new ConflictException('Room capacity and units must be valid.');
    const saved = await this.prisma.roomType.update({
      where: { id },
      data: {
        name: patch.name,
        description: patch.description,
        maxOccupancy: patch.maxOccupancy,
        maxAdults: patch.maxAdults,
        maxChildren: patch.maxChildren,
        totalUnits: patch.totalUnits,
      },
    });
    return this.toRoomType(saved);
  }

  async upsertRate(input: RateInput, partnerUserId: string): Promise<RoomRate> {
    await this.requireRoom(input.roomTypeId, partnerUserId);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(input.stayDate) ||
      input.priceMinor <= 0 ||
      input.currency !== 'VND'
    )
      throw new ConflictException('Rate date, currency, or price is invalid.');
    const stayDate = this.toDate(input.stayDate);
    const saved = await this.prisma.roomRate.upsert({
      where: { roomTypeId_stayDate: { roomTypeId: input.roomTypeId, stayDate } },
      create: {
        roomTypeId: input.roomTypeId,
        stayDate,
        priceMinor: BigInt(input.priceMinor),
        currency: 'VND',
        minStayNights: input.minStayNights,
        closedToArrival: input.closedToArrival,
        closedToDeparture: input.closedToDeparture,
      },
      update: {
        priceMinor: BigInt(input.priceMinor),
        currency: 'VND',
        minStayNights: input.minStayNights,
        closedToArrival: input.closedToArrival,
        closedToDeparture: input.closedToDeparture,
      },
    });
    return this.toRate(saved);
  }

  async upsertInventory(input: InventoryInput, partnerUserId: string): Promise<RoomInventory> {
    await this.requireRoom(input.roomTypeId, partnerUserId);
    const booked = input.bookedUnits ?? 0;
    const held = input.heldUnits ?? 0;
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(input.stayDate) ||
      input.totalUnits < 0 ||
      booked < 0 ||
      held < 0 ||
      booked + held > input.totalUnits
    )
      throw new ConflictException('Inventory units are invalid.');
    const stayDate = this.toDate(input.stayDate);
    const existing = await this.prisma.roomInventory.findUnique({
      where: { roomTypeId_stayDate: { roomTypeId: input.roomTypeId, stayDate } },
    });
    if (existing && input.version !== undefined && input.version !== existing.version)
      throw new ConflictException(
        'Inventory was changed by another request. Refresh before saving.'
      );
    const version = (existing?.version ?? 0) + 1;
    const saved = await this.prisma.roomInventory.upsert({
      where: { roomTypeId_stayDate: { roomTypeId: input.roomTypeId, stayDate } },
      create: {
        roomTypeId: input.roomTypeId,
        stayDate,
        totalUnits: input.totalUnits,
        bookedUnits: booked,
        heldUnits: held,
        status: input.status,
        version,
      },
      update: {
        totalUnits: input.totalUnits,
        bookedUnits: booked,
        heldUnits: held,
        status: input.status,
        version,
      },
    });
    return this.toInventory(saved);
  }

  async upsertPolicy(input: PolicyInput, partnerUserId: string): Promise<ListingPolicy> {
    await this.loadListing(input.listingId, partnerUserId);
    if (!input.title.trim() || !input.description.trim())
      throw new ConflictException('Policy title and description are required.');
    const data = {
      accommodationId: input.listingId,
      type: input.type,
      title: input.title,
      description: input.description,
      isRefundable: input.isRefundable ?? false,
      freeCancelUntilHours: input.freeCancelUntilHours ?? null,
    };
    const existing = await this.prisma.accommodationPolicy.findFirst({
      where: { accommodationId: input.listingId, type: input.type },
    });
    const saved = existing
      ? await this.prisma.accommodationPolicy.update({ where: { id: existing.id }, data })
      : await this.prisma.accommodationPolicy.create({ data });
    return this.toPolicy(saved);
  }

  async readiness(listingId: string, partnerUserId: string): Promise<ReadinessResult> {
    const listing = await this.loadListing(listingId, partnerUserId);
    const rooms = await this.prisma.roomType.findMany({
      where: { accommodationId: listingId, status: 'ACTIVE', deletedAt: null },
      select: { id: true },
    });
    const roomIds = rooms.map((room) => room.id);
    const today = this.today();
    const [futureInventory, futureRates, policyCount, mediaCount] = await Promise.all([
      roomIds.length
        ? this.prisma.roomInventory.count({
            where: {
              roomTypeId: { in: roomIds },
              stayDate: { gte: today },
              status: 'OPEN',
              totalUnits: { gt: 0 },
            },
          })
        : Promise.resolve(0),
      roomIds.length
        ? this.prisma.roomRate.count({
            where: {
              roomTypeId: { in: roomIds },
              stayDate: { gte: today },
              priceMinor: { gt: 0n },
            },
          })
        : Promise.resolve(0),
      this.prisma.accommodationPolicy.count({ where: { accommodationId: listingId } }),
      this.mediaCount(listingId),
    ]);
    const profileComplete = Boolean(
      listing.name && listing.description && listing.city && listing.addressLine
    );
    const checks: Array<[ReadinessResult['failedRules'][number]['key'], string, boolean, string]> =
      [
        ['PROFILE', 'Hồ sơ lưu trú', profileComplete, 'Bổ sung tên, mô tả, thành phố và địa chỉ.'],
        ['MEDIA', 'Ảnh lưu trú', mediaCount > 0, 'Tải lên ít nhất một ảnh đã kiểm duyệt.'],
        ['ROOM', 'Loại phòng', rooms.length > 0, 'Tạo ít nhất một loại phòng.'],
        [
          'FUTURE_INVENTORY',
          'Inventory tương lai',
          futureInventory > 0,
          'Mở inventory cho ít nhất một ngày tương lai.',
        ],
        ['PRICE', 'Giá phòng', futureRates > 0, 'Thiết lập giá VND cho ngày tương lai.'],
        ['POLICY', 'Chính sách', policyCount > 0, 'Thiết lập ít nhất một policy.'],
        [
          'VERIFIED_PARTNER',
          'Partner đã xác minh',
          listing.verificationStatus === 'VERIFIED',
          'Claim/partner verification phải được admin duyệt.',
        ],
      ];
    const failedRules = checks
      .filter(([, , passed]) => !passed)
      .map(([key, label, , message]) => ({ key, label, message }));
    const checkedAt = new Date().toISOString();
    const result: ReadinessResult = {
      listingId,
      passed: failedRules.length === 0,
      failedRules,
      checkedAt,
    };
    await this.prisma.listingReadinessCheck.create({
      data: {
        accommodationId: listingId,
        passed: result.passed,
        failedRules: failedRules as unknown as Prisma.InputJsonValue,
      },
    });
    if (result.passed)
      await this.prisma.accommodation.update({
        where: { id: listingId },
        data: { readinessPassedAt: new Date(checkedAt) },
      });
    return result;
  }

  async activate(listingId: string, partnerUserId: string): Promise<ListingProfile> {
    const listing = await this.loadListing(listingId, partnerUserId);
    const result = await this.readiness(listingId, partnerUserId);
    if (!result.passed)
      throw new ConflictException(
        `Listing is not ready: ${result.failedRules.map((rule) => rule.key).join(', ')}`
      );
    if (DB_TO_DOMAIN_VERIFICATION[listing.verificationStatus] !== 'VERIFIED')
      throw new ConflictException('Partner verification is required before activation.');
    const updated = await this.prisma.accommodation.update({
      where: { id: listingId },
      data: { status: 'ACTIVE' },
      include: LISTING_INCLUDE,
    });
    return this.toListing(updated, await this.mediaCount(listingId));
  }

  /**
   * Partner edits the listing profile. Identity fields (name, type, location) on a live listing
   * send it back to the admin queue, so a verified listing can never silently become another place.
   */
  async updateProfile(listingId: string, partnerUserId: string, patch: Record<string, unknown>): Promise<ListingProfile> {
    const listing = await this.loadListing(listingId, partnerUserId);
    if (listing.status === 'PENDING_REVIEW') throw new ConflictException('Cơ sở đang chờ duyệt, chưa thể chỉnh sửa.');
    const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);
    const data: Prisma.AccommodationUpdateInput = {};
    const name = str(patch.name, 160);
    if (name !== undefined && name.length >= 3) data.name = name;
    const description = str(patch.description, 4000);
    if (description !== undefined) data.description = description;
    const city = str(patch.city, 80);
    if (city) data.city = city;
    const address = str(patch.address, 240);
    if (address) data.addressLine = address;
    const type = str(patch.type, 20)?.toUpperCase();
    if (type && (ACCOMMODATION_TYPES as readonly string[]).includes(type)) data.type = type as (typeof ACCOMMODATION_TYPES)[number];
    const lat = Number(patch.lat);
    const lng = Number(patch.lng);
    if (patch.lat !== undefined && patch.lng !== undefined && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      data.lat = lat;
      data.lng = lng;
    }
    for (const key of ['checkInTime', 'checkOutTime'] as const) {
      const value = str(patch[key], 5);
      if (value !== undefined && (value === '' || /^\d{2}:\d{2}$/.test(value))) data[key] = value || null;
    }
    if (Array.isArray(patch.amenities)) data.amenities = patch.amenities.map((a) => String(a).trim().slice(0, 60)).filter(Boolean).slice(0, 40);
    const identityChanged =
      (data.name !== undefined && data.name !== listing.name) ||
      (data.city !== undefined && data.city !== listing.city) ||
      (data.addressLine !== undefined && data.addressLine !== listing.addressLine) ||
      (data.type !== undefined && data.type !== listing.type);
    if (listing.status === 'ACTIVE' && identityChanged) {
      Object.assign(data, { status: 'PENDING_REVIEW', verificationStatus: 'PENDING', bookability: 'DISCOVERY_ONLY' });
    }
    const updated = await this.prisma.accommodation.update({ where: { id: listingId }, data, include: LISTING_INCLUDE });
    if (data.lat !== undefined) {
      await this.prisma.$executeRaw`UPDATE accommodations SET location = ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography WHERE id = ${listingId}::uuid`;
    }
    if (listing.status === 'ACTIVE' && identityChanged) {
      await this.prisma.listingReviewEvent.create({ data: { accommodationId: listingId, action: 'SUBMITTED', reason: 'Đối tác đổi tên/loại hình/địa chỉ — cần duyệt lại.' } });
    }
    return this.toListing(updated, await this.mediaCount(listingId));
  }

  /**
   * Set price and/or open rooms for every night in [from, to] in one call (max 400 nights).
   * Nights that already have bookings/holds never get fewer units than are taken.
   */
  async setCalendar(
    roomTypeId: string,
    partnerUserId: string,
    input: { from: string; to: string; priceMinor?: number; totalUnits?: number; status?: 'OPEN' | 'CLOSED' | 'STOP_SELL' },
  ): Promise<{ nights: number; skippedNights: number }> {
    const room = await this.requireRoom(roomTypeId, partnerUserId);
    const from = new Date(`${input.from}T00:00:00.000Z`);
    const to = new Date(`${input.to}T00:00:00.000Z`);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) throw new ConflictException('Khoảng ngày không hợp lệ.');
    if (from < this.today()) throw new ConflictException('Không thể đặt lịch cho ngày đã qua.');
    const nights = Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1;
    if (nights > 400) throw new ConflictException('Tối đa 400 đêm mỗi lần.');
    const dates = Array.from({ length: nights }, (_, i) => new Date(from.getTime() + i * 86_400_000));
    const price = input.priceMinor === undefined ? undefined : Math.trunc(Number(input.priceMinor));
    if (price !== undefined && (!Number.isFinite(price) || price <= 0)) throw new ConflictException('Giá phải lớn hơn 0.');
    const units = input.totalUnits === undefined ? undefined : Math.trunc(Number(input.totalUnits));
    if (units !== undefined && (!Number.isFinite(units) || units < 0 || units > 10_000)) throw new ConflictException('Số phòng không hợp lệ.');
    if (price === undefined && units === undefined && input.status === undefined) throw new ConflictException('Không có gì để cập nhật.');
    let skippedNights = 0;
    if (price !== undefined) {
      await this.prisma.roomRate.updateMany({ where: { roomTypeId, stayDate: { gte: from, lte: to } }, data: { priceMinor: BigInt(price) } });
      await this.prisma.roomRate.createMany({ data: dates.map((stayDate) => ({ roomTypeId, stayDate, priceMinor: BigInt(price), currency: 'VND' })), skipDuplicates: true });
      if (Number(room.basePriceMinor) <= 0) await this.prisma.roomType.update({ where: { id: roomTypeId }, data: { basePriceMinor: BigInt(price) } });
    }
    if (units !== undefined || input.status !== undefined) {
      const totalUnits = units ?? room.totalUnits;
      const status = input.status ?? 'OPEN';
      await this.prisma.roomInventory.createMany({ data: dates.map((stayDate) => ({ roomTypeId, stayDate, totalUnits, status })), skipDuplicates: true });
      const updated = await this.prisma.$executeRaw`
        UPDATE room_inventory SET total_units = ${totalUnits}, status = ${status}::"InventoryStatus", version = version + 1, updated_at = now()
        WHERE room_type_id = ${roomTypeId}::uuid AND stay_date BETWEEN ${from}::date AND ${to}::date AND booked_units + held_units <= ${totalUnits}`;
      skippedNights = Math.max(0, nights - Number(updated));
    }
    return { nights, skippedNights };
  }

  /**
   * Partner hands a finished listing to the admin queue. Every readiness rule except the
   * admin-owned verification must pass, and the partner account itself must be approved.
   */
  async submitForReview(listingId: string, partnerUserId: string): Promise<{ listing: ListingProfile; readiness: ReadinessResult }> {
    const listing = await this.loadListing(listingId, partnerUserId);
    const partner = await this.prisma.partnerProfile.findUnique({ where: { userId: partnerUserId }, select: { status: true } });
    if (partner?.status !== 'ACTIVE') throw new ConflictException('Tài khoản đối tác chưa được duyệt.');
    if (listing.status === 'ACTIVE' || listing.status === 'PENDING_REVIEW')
      throw new ConflictException('Cơ sở này đang được duyệt hoặc đã hoạt động.');
    const readiness = await this.readiness(listingId, partnerUserId);
    const blocking = readiness.failedRules.filter((rule) => rule.key !== 'VERIFIED_PARTNER');
    if (blocking.length > 0)
      throw new ConflictException(`Chưa đủ điều kiện gửi duyệt: ${blocking.map((rule) => rule.label).join(', ')}.`);
    const updated = await this.prisma.accommodation.update({
      where: { id: listingId },
      data: { status: 'PENDING_REVIEW', verificationStatus: 'PENDING' },
      include: LISTING_INCLUDE,
    });
    await this.prisma.listingReviewEvent.create({ data: { accommodationId: listingId, action: 'SUBMITTED', actorId: null } });
    return { listing: this.toListing(updated, await this.mediaCount(listingId)), readiness };
  }

  /** Review trail the partner can read (admin reasons for reject/suspend). */
  async reviewEvents(listingId: string, partnerUserId: string) {
    await this.loadListing(listingId, partnerUserId);
    const rows = await this.prisma.listingReviewEvent.findMany({ where: { accommodationId: listingId }, orderBy: { createdAt: 'desc' }, take: 20 });
    return rows.map((row) => ({ action: row.action, reason: row.reason, createdAt: row.createdAt.toISOString() }));
  }

  async listPolicies(listingId: string, partnerUserId: string): Promise<ListingPolicy[]> {
    await this.loadListing(listingId, partnerUserId);
    const rows = await this.prisma.accommodationPolicy.findMany({ where: { accommodationId: listingId }, orderBy: { createdAt: 'asc' } });
    return rows.map((row) => this.toPolicy(row));
  }

  /** Day-by-day price and availability for one room type (max 120 nights per read). */
  async getCalendar(roomTypeId: string, partnerUserId: string, fromIso?: string, days = 60) {
    const room = await this.requireRoom(roomTypeId, partnerUserId);
    const parsed = fromIso ? new Date(`${fromIso}T00:00:00.000Z`) : this.today();
    const from = Number.isNaN(parsed.getTime()) ? this.today() : parsed;
    const span = Math.min(120, Math.max(1, Math.trunc(days) || 60));
    const to = new Date(from.getTime() + (span - 1) * 86_400_000);
    const [rates, inventory] = await Promise.all([
      this.prisma.roomRate.findMany({ where: { roomTypeId, stayDate: { gte: from, lte: to } } }),
      this.prisma.roomInventory.findMany({ where: { roomTypeId, stayDate: { gte: from, lte: to } } }),
    ]);
    const key = (d: Date) => d.toISOString().slice(0, 10);
    const rateBy = new Map(rates.map((r) => [key(r.stayDate), Number(r.priceMinor)]));
    const invBy = new Map(inventory.map((i) => [key(i.stayDate), i]));
    return {
      roomTypeId,
      basePriceMinor: Number(room.basePriceMinor),
      totalUnits: room.totalUnits,
      days: Array.from({ length: span }, (_, i) => {
        const date = key(new Date(from.getTime() + i * 86_400_000));
        const inv = invBy.get(date);
        return {
          date,
          priceMinor: rateBy.get(date) ?? null,
          totalUnits: inv?.totalUnits ?? null,
          bookedUnits: inv?.bookedUnits ?? 0,
          heldUnits: inv?.heldUnits ?? 0,
          status: inv?.status ?? null,
        };
      }),
    };
  }

  async suspend(listingId: string, partnerUserId: string): Promise<ListingProfile> {
    await this.loadListing(listingId, partnerUserId);
    const updated = await this.prisma.accommodation.update({
      where: { id: listingId },
      data: { status: 'SUSPENDED' },
      include: LISTING_INCLUDE,
    });
    return this.toListing(updated, await this.mediaCount(listingId));
  }

  // ─── Persistence helpers ───

  private async loadListing(id: string, partnerUserId?: string): Promise<ListingRow> {
    const row = await this.prisma.accommodation.findFirst({
      where: { id, deletedAt: null },
      include: LISTING_INCLUDE,
    });
    if (!row || (partnerUserId && row.partner?.userId !== partnerUserId))
      throw new NotFoundException('Listing not found.');
    return row;
  }

  private async requireRoom(roomTypeId: string, partnerUserId: string): Promise<RoomTypeRow> {
    const room = await this.prisma.roomType.findFirst({
      where: { id: roomTypeId, deletedAt: null },
    });
    if (!room) throw new NotFoundException('Room type not found.');
    await this.loadListing(room.accommodationId, partnerUserId);
    return room;
  }

  /** Read-only partner lookup; returns null when the actor has no partner profile. */
  private async partnerProfileFor(userId: string): Promise<{ id: string } | null> {
    if (!UUID_PATTERN.test(userId)) return null;
    return this.prisma.partnerProfile.findUnique({ where: { userId }, select: { id: true } });
  }

  /** Resolves the partner profile for the acting user, provisioning a pending one when absent. */
  private async resolvePartner(userId: string): Promise<{ id: string }> {
    if (!UUID_PATTERN.test(userId))
      throw new ConflictException('A persisted user is required to create a listing.');
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw new ConflictException('A persisted user is required to create a listing.');
    const existing = await this.prisma.partnerProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (existing) return existing;
    return this.prisma.partnerProfile.create({
      data: { userId, businessName: `Partner ${userId}`, status: 'PENDING' },
      select: { id: true },
    });
  }

  private mediaCount(listingId: string): Promise<number> {
    return this.prisma.mediaAsset.count({
      where: { ownerType: 'ACCOMMODATION', ownerId: listingId, deletedAt: null },
    });
  }

  // ─── Mapping helpers ───

  private toListing(row: ListingRow, mediaCount: number): ListingProfile {
    return {
      id: row.id,
      partnerUserId: row.partner?.userId ?? '',
      name: row.name,
      description: row.description ?? '',
      city: row.city ?? '',
      address: row.addressLine ?? '',
      mediaCount,
      amenities: row.amenities,
      verificationStatus: DB_TO_DOMAIN_VERIFICATION[row.verificationStatus],
      status: DB_TO_DOMAIN_LISTING_STATUS[row.status],
      readinessPassedAt: row.readinessPassedAt?.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      slug: row.slug,
      type: row.type,
      lat: row.lat == null ? undefined : Number(row.lat),
      lng: row.lng == null ? undefined : Number(row.lng),
      checkInTime: row.checkInTime ?? undefined,
      checkOutTime: row.checkOutTime ?? undefined,
      bookability: row.bookability,
    };
  }

  private toRoomType(row: RoomTypeRow): RoomType {
    return {
      id: row.id,
      listingId: row.accommodationId,
      name: row.name,
      description: row.description ?? '',
      maxOccupancy: row.maxOccupancy,
      maxAdults: row.maxAdults ?? 0,
      maxChildren: row.maxChildren ?? 0,
      totalUnits: row.totalUnits,
      basePriceMinor: Number(row.basePriceMinor),
      archived: row.status !== 'ACTIVE',
    };
  }

  private toRate(row: Prisma.RoomRateGetPayload<Record<string, never>>): RoomRate {
    return {
      id: row.id,
      roomTypeId: row.roomTypeId,
      stayDate: this.dateOnly(row.stayDate),
      priceMinor: Number(row.priceMinor),
      currency: 'VND',
      minStayNights: row.minStayNights,
      closedToArrival: row.closedToArrival,
      closedToDeparture: row.closedToDeparture,
    };
  }

  private toInventory(row: Prisma.RoomInventoryGetPayload<Record<string, never>>): RoomInventory {
    return {
      id: row.id,
      roomTypeId: row.roomTypeId,
      stayDate: this.dateOnly(row.stayDate),
      totalUnits: row.totalUnits,
      bookedUnits: row.bookedUnits,
      heldUnits: row.heldUnits,
      status: row.status,
      version: row.version,
    };
  }

  private toPolicy(
    row: Prisma.AccommodationPolicyGetPayload<Record<string, never>>
  ): ListingPolicy {
    return {
      id: row.id,
      listingId: row.accommodationId,
      type: row.type,
      title: row.title ?? '',
      description: row.description ?? '',
      isRefundable: row.isRefundable,
      freeCancelUntilHours: row.freeCancelUntilHours ?? undefined,
    };
  }

  private slug(name: string): string {
    const base = name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/gi, 'd')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    return `${base || 'listing'}-${randomUUID().slice(0, 8)}`;
  }

  private today(): Date {
    return this.toDate(new Date().toISOString().slice(0, 10));
  }

  private toDate(date: string): Date {
    return new Date(`${date}T00:00:00.000Z`);
  }

  private dateOnly(value: Date): string {
    return value.toISOString().slice(0, 10);
  }
}
