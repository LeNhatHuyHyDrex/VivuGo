import { PrismaService } from '../database/prisma.service';
import { AdminService } from './admin.service';

describe('AdminService (Prisma-backed)', () => {
  let prisma: Record<string, any>;
  let service: AdminService;

  beforeEach(() => {
    prisma = {
      user: { count: jest.fn() },
      place: { count: jest.fn() },
      partnerProfile: { count: jest.fn() },
      accommodation: { count: jest.fn() },
      booking: { count: jest.fn() },
      accommodationClaim: { count: jest.fn() },
    };
    prisma.$transaction = jest.fn((arg: any) =>
      typeof arg === 'function' ? arg(prisma) : Promise.all(arg)
    );
    service = new AdminService(prisma as unknown as PrismaService);
  });

  it('aggregates live entity counts into the dashboard overview', async () => {
    prisma.user.count.mockResolvedValueOnce(120).mockResolvedValueOnce(118);
    prisma.place.count.mockResolvedValueOnce(42);
    prisma.partnerProfile.count.mockResolvedValueOnce(9).mockResolvedValueOnce(7);
    prisma.accommodation.count.mockResolvedValueOnce(15).mockResolvedValueOnce(11);
    prisma.booking.count
      .mockResolvedValueOnce(64)
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(30);
    prisma.accommodationClaim.count.mockResolvedValueOnce(6).mockResolvedValueOnce(2);

    const overview = await service.overview();

    expect(overview).toMatchObject({
      users: { total: 120, active: 118 },
      places: { total: 42 },
      partners: { total: 9, active: 7 },
      accommodations: { total: 15, active: 11 },
      bookings: { total: 64, pendingPayment: 5, confirmed: 30 },
      claims: { total: 6, pendingReview: 2 },
    });
    expect(typeof overview.generatedAt).toBe('string');
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it('scopes the pending-review claim count to the review queue statuses', async () => {
    prisma.user.count.mockResolvedValue(0);
    prisma.place.count.mockResolvedValue(0);
    prisma.partnerProfile.count.mockResolvedValue(0);
    prisma.accommodation.count.mockResolvedValue(0);
    prisma.booking.count.mockResolvedValue(0);
    prisma.accommodationClaim.count.mockResolvedValue(0);

    await service.overview();

    const claimCountCalls = prisma.accommodationClaim.count.mock.calls;
    expect(claimCountCalls[1][0]).toEqual({
      where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } },
    });
  });
});
