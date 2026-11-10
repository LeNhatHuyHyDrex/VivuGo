import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { NotificationService } from '../notifications/notification.service';
import { AuthService } from '../auth/auth.service';
import { PrismaService } from '../database/prisma.service';

/**
 * Partner onboarding and listing approval.
 *
 * Roles (RBAC): a USER applies → an ADMIN/OWNER approves the partner (grants PARTNER) →
 * the PARTNER builds listings and submits them → an ADMIN/OWNER approves each listing, which is
 * the only path that makes a partner listing VERIFIED + VIVUGO_BOOKABLE. Every decision is
 * recorded with the acting admin and a reason when it removes access.
 */

export const PARTNER_BUSINESS_TYPES = ['HOTEL', 'HOMESTAY', 'VILLA', 'RESORT', 'HOSTEL', 'APARTMENT', 'GUESTHOUSE', 'RESTAURANT', 'OTHER'] as const;
export type PartnerStatus = 'PENDING' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED';

export interface PartnerApplicationInput {
  businessName: string;
  businessType: string;
  legalName?: string;
  taxCode?: string;
  contactEmail?: string;
  contactPhone: string;
  city: string;
  address?: string;
  website?: string;
  note?: string;
}

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

const PROFILE_SELECT = {
  id: true,
  userId: true,
  businessName: true,
  legalName: true,
  taxCode: true,
  contactEmail: true,
  contactPhone: true,
  status: true,
  verifiedAt: true,
  businessType: true,
  city: true,
  address: true,
  website: true,
  applicationNote: true,
  submittedAt: true,
  decisionReason: true,
  decidedAt: true,
  createdAt: true,
} as const;

type ProfileRow = {
  id: string;
  userId: string;
  businessName: string;
  legalName: string | null;
  taxCode: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  status: string;
  verifiedAt: Date | null;
  businessType: string | null;
  city: string | null;
  address: string | null;
  website: string | null;
  applicationNote: string | null;
  submittedAt: Date | null;
  decisionReason: string | null;
  decidedAt: Date | null;
  createdAt: Date;
};

const view = (row: ProfileRow) => ({
  ...row,
  verifiedAt: row.verifiedAt?.toISOString() ?? null,
  submittedAt: row.submittedAt?.toISOString() ?? null,
  decidedAt: row.decidedAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
});

@Injectable()
export class PartnerOnboardingService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly auth?: AuthService,
    @Optional() private readonly notifications?: NotificationService,
  ) {}

  // ─── Applicant (web) ───

  async myApplication(userId: string) {
    const row = await this.prisma.partnerProfile.findUnique({ where: { userId }, select: PROFILE_SELECT });
    return row ? view(row) : null;
  }

  async apply(userId: string, raw: unknown) {
    const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const businessName = text(input.businessName, 160);
    const businessType = text(input.businessType, 20).toUpperCase();
    const contactPhone = text(input.contactPhone, 30);
    const city = text(input.city, 80);
    if (businessName.length < 3) throw new BadRequestException('Tên cơ sở / doanh nghiệp cần ít nhất 3 ký tự.');
    if (!(PARTNER_BUSINESS_TYPES as readonly string[]).includes(businessType)) throw new BadRequestException('Loại hình kinh doanh không hợp lệ.');
    if (!/^[+\d][\d\s.-]{7,}$/.test(contactPhone)) throw new BadRequestException('Số điện thoại liên hệ không hợp lệ.');
    if (!city) throw new BadRequestException('Hãy cho biết tỉnh/thành phố.');
    const website = text(input.website, 300);
    if (website && !/^https?:\/\//i.test(website)) throw new BadRequestException('Website phải bắt đầu bằng http:// hoặc https://');
    const contactEmail = text(input.contactEmail, 160);
    if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) throw new BadRequestException('Email liên hệ không hợp lệ.');

    const existing = await this.prisma.partnerProfile.findUnique({ where: { userId }, select: { status: true } });
    if (existing?.status === 'ACTIVE') throw new ConflictException('Tài khoản đã là đối tác.');
    if (existing?.status === 'SUSPENDED') throw new ConflictException('Tài khoản đối tác đang bị tạm ngưng, vui lòng liên hệ quản trị viên.');

    const data = {
      businessName,
      businessType,
      legalName: text(input.legalName, 200) || null,
      taxCode: text(input.taxCode, 30) || null,
      contactEmail: contactEmail || null,
      contactPhone,
      city,
      address: text(input.address, 240) || null,
      website: website || null,
      applicationNote: text(input.note, 1000) || null,
      status: 'PENDING',
      submittedAt: new Date(),
      decisionReason: null,
      decidedAt: null,
      decidedBy: null,
    };
    const row = await this.prisma.partnerProfile.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
      select: PROFILE_SELECT,
    });
    return view(row);
  }

  // ─── Admin: partners ───

  async listPartners(status?: string, q?: string) {
    const rows = await this.prisma.partnerProfile.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(q
          ? {
              OR: [
                { businessName: { contains: q, mode: 'insensitive' as const } },
                { contactPhone: { contains: q } },
                { user: { email: { contains: q, mode: 'insensitive' as const } } },
              ],
            }
          : {}),
      },
      select: {
        ...PROFILE_SELECT,
        user: { select: { email: true, displayName: true, avatarUrl: true } },
        _count: { select: { accommodations: true, claims: true } },
      },
      orderBy: [{ submittedAt: 'desc' }, { createdAt: 'desc' }],
      take: 200,
    });
    const counts = await this.prisma.partnerProfile.groupBy({ by: ['status'], _count: { _all: true } });
    return {
      data: rows.map((row) => ({
        ...view(row),
        user: row.user,
        listings: row._count.accommodations,
        claims: row._count.claims,
        // Seeded demo partners are flagged so admins never mistake them for real agreements.
        isDemo: row.applicationNote === null && row.submittedAt === null && (row.user?.email ?? '').endsWith('@seed.vivugo.invalid'),
      })),
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
    };
  }

  async decidePartner(id: string, actorId: string, action: 'APPROVE' | 'REJECT' | 'SUSPEND' | 'REINSTATE', reason?: string) {
    const partner = await this.prisma.partnerProfile.findUnique({ where: { id }, select: { id: true, userId: true, status: true } });
    if (!partner) throw new NotFoundException('Không tìm thấy đối tác.');
    const note = reason?.trim() || null;
    if ((action === 'REJECT' || action === 'SUSPEND') && (!note || note.length < 5)) throw new BadRequestException('Cần ghi lý do (ít nhất 5 ký tự).');
    const allowed: Record<typeof action, string[]> = {
      APPROVE: ['PENDING', 'REJECTED'],
      REJECT: ['PENDING'],
      SUSPEND: ['ACTIVE'],
      REINSTATE: ['SUSPENDED'],
    };
    if (!allowed[action].includes(partner.status)) throw new ConflictException(`Không thể ${action} đối tác đang ở trạng thái ${partner.status}.`);

    const nextStatus: PartnerStatus = action === 'APPROVE' || action === 'REINSTATE' ? 'ACTIVE' : action === 'REJECT' ? 'REJECTED' : 'SUSPENDED';
    await this.prisma.$transaction(async (tx) => {
      await tx.partnerProfile.update({
        where: { id },
        data: {
          status: nextStatus,
          decisionReason: note,
          decidedAt: new Date(),
          decidedBy: actorId,
          ...(nextStatus === 'ACTIVE' ? { verifiedAt: new Date() } : {}),
        },
      });
      if (nextStatus === 'ACTIVE') {
        // The PARTNER role is what unlocks the partner portal and its permissions.
        await tx.userRoleAssignment.upsert({
          where: { userId_role: { userId: partner.userId, role: 'PARTNER' } },
          update: {},
          create: { userId: partner.userId, role: 'PARTNER' },
        });
      } else if (nextStatus === 'SUSPENDED') {
        await tx.userRoleAssignment.deleteMany({ where: { userId: partner.userId, role: 'PARTNER' } });
        // A suspended partner's listings stop taking bookings immediately.
        const listings = await tx.accommodation.findMany({ where: { partnerId: id, status: 'ACTIVE', deletedAt: null }, select: { id: true } });
        if (listings.length > 0) {
          await tx.accommodation.updateMany({ where: { id: { in: listings.map((l) => l.id) } }, data: { status: 'SUSPENDED', bookability: 'DISCOVERY_ONLY' } });
          await tx.listingReviewEvent.createMany({ data: listings.map((l) => ({ accommodationId: l.id, action: 'SUSPENDED', reason: `Đối tác bị tạm ngưng: ${note}`, actorId })) });
        }
        // …and so do their restaurants (no new table bookings).
        await tx.restaurant.updateMany({ where: { partnerId: id, partnerStatus: 'ACTIVE' }, data: { partnerStatus: 'SUSPENDED', status: 'INACTIVE', reviewReason: `Đối tác bị tạm ngưng: ${note}` } });
      }
    });
    // Partner role/scope just changed; don't let a cached principal keep the old portal access.
    this.auth?.invalidatePrincipal(partner.userId);
    const copy: Record<typeof action, { title: string; body: string }> = {
      APPROVE: { title: 'Đơn đối tác đã được duyệt', body: 'Chúc mừng! Bạn đã là đối tác VivuGo. Hãy vào cổng đối tác để tạo cơ sở và mở bán.' },
      REJECT: { title: 'Đơn đối tác chưa được duyệt', body: `Lý do: ${note}. Bạn có thể sửa thông tin và gửi lại.` },
      SUSPEND: { title: 'Tài khoản đối tác bị tạm ngưng', body: `Lý do: ${note}` },
      REINSTATE: { title: 'Tài khoản đối tác đã được khôi phục', body: 'Bạn có thể tiếp tục quản lý cơ sở của mình.' },
    };
    void this.notifications?.notify(partner.userId, {
      type: `partner.${action.toLowerCase()}`,
      title: copy[action].title,
      body: copy[action].body,
      deepLink: '/partner',
      payload: { partnerId: id, status: nextStatus },
    });
    return this.prisma.partnerProfile.findUnique({ where: { id }, select: PROFILE_SELECT }).then((row) => (row ? view(row) : null));
  }

  // ─── Admin: listings ───

  async listListings(status?: string, q?: string) {
    const rows = await this.prisma.accommodation.findMany({
      where: {
        deletedAt: null,
        partnerId: { not: null },
        ...(status ? { status: status as never } : {}),
        ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' as const } }, { city: { contains: q, mode: 'insensitive' as const } }] } : {}),
      },
      select: {
        id: true,
        slug: true,
        name: true,
        type: true,
        city: true,
        addressLine: true,
        status: true,
        verificationStatus: true,
        bookability: true,
        googlePlaceId: true,
        updatedAt: true,
        partner: { select: { id: true, businessName: true, status: true } },
        roomTypes: { where: { deletedAt: null }, select: { basePriceMinor: true } },
        reviewEvents: { orderBy: { createdAt: 'desc' }, take: 1, select: { action: true, reason: true, createdAt: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 300,
    });
    const ids = rows.map((r) => r.id);
    const [media, counts] = await Promise.all([
      ids.length
        ? this.prisma.mediaAsset.groupBy({ by: ['ownerId'], where: { ownerType: 'ACCOMMODATION', ownerId: { in: ids }, deletedAt: null }, _count: { _all: true } })
        : Promise.resolve([]),
      this.prisma.accommodation.groupBy({ by: ['status'], where: { deletedAt: null, partnerId: { not: null } }, _count: { _all: true } }),
    ]);
    const mediaBy = new Map(media.map((m) => [m.ownerId, m._count._all]));
    return {
      data: rows.map((row) => {
        const prices = row.roomTypes.map((r) => Number(r.basePriceMinor)).filter((p) => p > 0);
        const cover = null;
        return {
          id: row.id,
          slug: row.slug,
          name: row.name,
          type: row.type,
          city: row.city,
          addressLine: row.addressLine,
          status: row.status,
          verificationStatus: row.verificationStatus,
          bookability: row.bookability,
          partner: row.partner,
          rooms: row.roomTypes.length,
          priceFromMinor: prices.length ? Math.min(...prices) : null,
          photos: mediaBy.get(row.id) ?? 0,
          isDemo: (row.googlePlaceId ?? '').startsWith('demo-partner-'),
          lastEvent: row.reviewEvents[0] ? { ...row.reviewEvents[0], createdAt: row.reviewEvents[0].createdAt.toISOString() } : null,
          cover,
          updatedAt: row.updatedAt.toISOString(),
        };
      }),
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
    };
  }

  async listingDetail(id: string) {
    const row = await this.prisma.accommodation.findFirst({
      where: { id, deletedAt: null, partnerId: { not: null } },
      include: {
        partner: { select: { id: true, businessName: true, status: true, contactPhone: true, contactEmail: true } },
        roomTypes: { where: { deletedAt: null }, select: { id: true, name: true, maxOccupancy: true, totalUnits: true, basePriceMinor: true, status: true } },
        policies: { select: { type: true, title: true, description: true } },
        reviewEvents: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });
    if (!row) throw new NotFoundException('Không tìm thấy cơ sở.');
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const roomIds = row.roomTypes.map((r) => r.id);
    const [media, futureRates, futureInventory, readiness] = await Promise.all([
      this.prisma.mediaAsset.findMany({ where: { ownerType: 'ACCOMMODATION', ownerId: id, deletedAt: null }, orderBy: { sortOrder: 'asc' }, select: { id: true, secureUrl: true, moderationState: true, isCover: true } }),
      roomIds.length ? this.prisma.roomRate.count({ where: { roomTypeId: { in: roomIds }, stayDate: { gte: today }, priceMinor: { gt: 0n } } }) : Promise.resolve(0),
      roomIds.length ? this.prisma.roomInventory.count({ where: { roomTypeId: { in: roomIds }, stayDate: { gte: today }, totalUnits: { gt: 0 } } }) : Promise.resolve(0),
      this.prisma.listingReadinessCheck.findFirst({ where: { accommodationId: id }, orderBy: { checkedAt: 'desc' } }),
    ]);
    const checks = this.approvalChecks({ ...row, rooms: row.roomTypes.length, policies: row.policies.length, futureRates, futureInventory, approvedMedia: media.filter((m) => m.moderationState === 'APPROVED' || m.moderationState === 'NONE').length, partnerActive: row.partner?.status === 'ACTIVE' });
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      type: row.type,
      description: row.description,
      city: row.city,
      addressLine: row.addressLine,
      lat: row.lat,
      lng: row.lng,
      status: row.status,
      verificationStatus: row.verificationStatus,
      bookability: row.bookability,
      amenities: row.amenities,
      checkInTime: row.checkInTime,
      checkOutTime: row.checkOutTime,
      partner: row.partner,
      rooms: row.roomTypes.map((r) => ({ ...r, basePriceMinor: Number(r.basePriceMinor) })),
      policies: row.policies,
      media: media.map((m) => ({ id: m.id, url: m.secureUrl, moderationState: m.moderationState, isCover: m.isCover })),
      futureRates,
      futureInventory,
      checks,
      lastReadinessAt: readiness?.checkedAt.toISOString() ?? null,
      events: row.reviewEvents.map((e) => ({ action: e.action, reason: e.reason, createdAt: e.createdAt.toISOString() })),
    };
  }

  private approvalChecks(input: { name: string; description: string | null; city: string | null; addressLine: string | null; rooms: number; policies: number; futureRates: number; futureInventory: number; approvedMedia: number; partnerActive: boolean }) {
    return [
      { key: 'PARTNER', label: 'Đối tác đã được duyệt', passed: input.partnerActive },
      { key: 'PROFILE', label: 'Hồ sơ đầy đủ (tên, mô tả, thành phố, địa chỉ)', passed: Boolean(input.name && input.description && input.city && input.addressLine) },
      { key: 'MEDIA', label: 'Có ảnh đã duyệt', passed: input.approvedMedia > 0 },
      { key: 'ROOM', label: 'Có loại phòng', passed: input.rooms > 0 },
      { key: 'PRICE', label: 'Có giá cho ngày tương lai', passed: input.futureRates > 0 },
      { key: 'INVENTORY', label: 'Có phòng trống ngày tương lai', passed: input.futureInventory > 0 },
      { key: 'POLICY', label: 'Có chính sách', passed: input.policies > 0 },
    ];
  }

  async decideListing(id: string, actorId: string, action: 'APPROVE' | 'REJECT' | 'SUSPEND' | 'REOPEN', reason?: string) {
    const detail = await this.listingDetail(id);
    const note = reason?.trim() || null;
    if ((action === 'REJECT' || action === 'SUSPEND') && (!note || note.length < 5)) throw new BadRequestException('Cần ghi lý do (ít nhất 5 ký tự).');
    const allowed: Record<typeof action, string[]> = {
      APPROVE: ['PENDING_REVIEW', 'SUSPENDED', 'REJECTED', 'DRAFT'],
      REJECT: ['PENDING_REVIEW'],
      SUSPEND: ['ACTIVE'],
      REOPEN: ['REJECTED', 'SUSPENDED'],
    };
    if (!allowed[action].includes(detail.status)) throw new ConflictException(`Không thể thực hiện với cơ sở đang ở trạng thái ${detail.status}.`);
    if (action === 'APPROVE') {
      const failed = detail.checks.filter((c) => !c.passed);
      if (failed.length > 0) throw new ConflictException(`Chưa đủ điều kiện duyệt: ${failed.map((c) => c.label).join('; ')}.`);
    }
    const data =
      action === 'APPROVE'
        ? { status: 'ACTIVE' as const, verificationStatus: 'VERIFIED' as const, bookability: 'VIVUGO_BOOKABLE' as const, freshness: 'FRESH' as const, readinessPassedAt: new Date() }
        : action === 'REJECT'
          ? { status: 'REJECTED' as const, verificationStatus: 'REJECTED' as const, bookability: 'DISCOVERY_ONLY' as const }
          : action === 'SUSPEND'
            ? { status: 'SUSPENDED' as const, bookability: 'DISCOVERY_ONLY' as const }
            : { status: 'DRAFT' as const, verificationStatus: 'PENDING' as const };
    await this.prisma.$transaction(async (tx) => {
      await tx.accommodation.update({ where: { id }, data });
      if (action === 'APPROVE') await tx.listingReadinessCheck.create({ data: { accommodationId: id, passed: true } });
      await tx.listingReviewEvent.create({ data: { accommodationId: id, action: action === 'APPROVE' ? 'APPROVED' : action === 'REJECT' ? 'REJECTED' : action === 'SUSPEND' ? 'SUSPENDED' : 'REOPENED', reason: note, actorId } });
    });
    return this.listingDetail(id);
  }
}
