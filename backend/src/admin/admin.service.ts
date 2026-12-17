import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { AdminOverview, AdminPulse } from './admin.types';

/** Review-queue statuses that still need an admin decision. */
const CLAIM_PENDING_REVIEW = ['SUBMITTED', 'UNDER_REVIEW'] as const;

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Aggregated entity counts for the admin dashboard.
   * Every value is a real `count()` over the persisted tables — no estimates or cached totals.
   */
  async overview(): Promise<AdminOverview> {
    const [
      users,
      activeUsers,
      places,
      partners,
      activePartners,
      accommodations,
      activeAccommodations,
      bookings,
      pendingPaymentBookings,
      confirmedBookings,
      claims,
      pendingReviewClaims,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: 'ACTIVE' } }),
      this.prisma.place.count({ where: { deletedAt: null } }),
      this.prisma.partnerProfile.count(),
      this.prisma.partnerProfile.count({ where: { status: 'ACTIVE' } }),
      this.prisma.accommodation.count({ where: { deletedAt: null } }),
      this.prisma.accommodation.count({ where: { status: 'ACTIVE', deletedAt: null } }),
      this.prisma.booking.count(),
      this.prisma.booking.count({ where: { status: 'PENDING_PAYMENT' } }),
      this.prisma.booking.count({ where: { status: 'CONFIRMED' } }),
      this.prisma.accommodationClaim.count(),
      this.prisma.accommodationClaim.count({
        where: { status: { in: [...CLAIM_PENDING_REVIEW] } },
      }),
    ]);

    return {
      users: { total: users, active: activeUsers },
      places: { total: places },
      partners: { total: partners, active: activePartners },
      accommodations: { total: accommodations, active: activeAccommodations },
      bookings: {
        total: bookings,
        pendingPayment: pendingPaymentBookings,
        confirmed: confirmedBookings,
      },
      claims: { total: claims, pendingReview: pendingReviewClaims },
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Work queues, 14-day trends, top destinations and latest activity for the dashboard.
   * All values are live aggregates (no caches, no estimates).
   */
  async pulse(): Promise<AdminPulse> {
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    since.setUTCDate(since.getUTCDate() - 13);

    const [
      tripsPending,
      reviewsPending,
      mediaPending,
      reportsOpen,
      claimsPending,
      listingsPending,
      newsPending,
      userDays,
      tripDays,
      bookingDays,
      destinations,
      revenue,
      recentUsers,
      recentTrips,
      recentBookings,
    ] = await Promise.all([
      this.prisma.trip.count({ where: { visibility: { not: 'PRIVATE' }, moderationState: 'PENDING', deletedAt: null } }),
      this.prisma.review.count({ where: { status: 'PENDING', deletedAt: null } }),
      this.prisma.mediaAsset.count({ where: { moderationState: 'PENDING', deletedAt: null } }),
      this.prisma.moderationReport.count({ where: { status: 'OPEN' } }),
      this.prisma.accommodationClaim.count({ where: { status: { in: [...CLAIM_PENDING_REVIEW] } } }),
      this.prisma.accommodation.count({ where: { status: 'PENDING_REVIEW', deletedAt: null } }),
      this.prisma.newsArticle.count({ where: { status: 'PENDING' } }),
      this.prisma.$queryRaw<Array<{ day: Date; n: bigint }>>`SELECT date_trunc('day', created_at) AS day, count(*)::bigint AS n FROM users WHERE created_at >= ${since} GROUP BY 1`,
      this.prisma.$queryRaw<Array<{ day: Date; n: bigint }>>`SELECT date_trunc('day', created_at) AS day, count(*)::bigint AS n FROM trips WHERE created_at >= ${since} AND deleted_at IS NULL GROUP BY 1`,
      this.prisma.$queryRaw<Array<{ day: Date; n: bigint }>>`SELECT date_trunc('day', created_at) AS day, count(*)::bigint AS n FROM bookings WHERE created_at >= ${since} GROUP BY 1`,
      this.prisma.trip.groupBy({
        by: ['destinationSummary'],
        where: { deletedAt: null, destinationSummary: { not: null } },
        _count: { _all: true },
        orderBy: { _count: { destinationSummary: 'desc' } },
        take: 5,
      }),
      // Demo checkouts move no money, so they are not revenue.
      this.prisma.booking.aggregate({
        where: { status: { in: ['CONFIRMED', 'COMPLETED'] }, payments: { none: { provider: 'MOCK', status: 'SUCCESS' } } },
        _sum: { totalMinor: true },
      }),
      this.prisma.user.findMany({ orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, displayName: true, email: true, createdAt: true } }),
      this.prisma.trip.findMany({ where: { deletedAt: null }, orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, title: true, destinationSummary: true, createdAt: true, owner: { select: { displayName: true } } } }),
      this.prisma.booking.findMany({ orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, bookingCode: true, status: true, totalMinor: true, createdAt: true, accommodation: { select: { name: true } } } }),
    ]);

    const days = Array.from({ length: 14 }, (_, i) => {
      const d = new Date(since);
      d.setUTCDate(d.getUTCDate() + i);
      return d.toISOString().slice(0, 10);
    });
    const series = (rows: Array<{ day: Date; n: bigint }>) => {
      const map = new Map(rows.map((row) => [new Date(row.day).toISOString().slice(0, 10), Number(row.n)]));
      return days.map((day) => map.get(day) ?? 0);
    };

    const activity = [
      ...recentUsers.map((u) => ({ kind: 'USER' as const, id: u.id, title: u.displayName || u.email || 'Người dùng mới', detail: 'Tài khoản mới', at: u.createdAt.toISOString() })),
      ...recentTrips.map((t) => ({ kind: 'TRIP' as const, id: t.id, title: t.title, detail: [t.destinationSummary, t.owner?.displayName].filter(Boolean).join(' · ') || 'Lịch trình mới', at: t.createdAt.toISOString() })),
      ...recentBookings.map((b) => ({ kind: 'BOOKING' as const, id: b.id, title: b.accommodation?.name ?? b.bookingCode, detail: `${b.bookingCode} · ${b.status}`, at: b.createdAt.toISOString(), amountMinor: Number(b.totalMinor) })),
    ]
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 8);

    return {
      queues: { tripsPending, reviewsPending, mediaPending, reportsOpen, claimsPending, listingsPending, newsPending },
      trends: { days, users: series(userDays), trips: series(tripDays), bookings: series(bookingDays) },
      topDestinations: destinations.map((row) => ({ name: row.destinationSummary ?? '—', trips: row._count._all })),
      revenueMinor: Number(revenue._sum.totalMinor ?? 0),
      activity,
      generatedAt: new Date().toISOString(),
    };
  }
}
