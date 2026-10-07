import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { AdminOverview } from './admin.types';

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
    ] = await this.prisma.$transaction([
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
}
