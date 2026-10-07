import { BookingController } from './booking.controller';
import { BookingService } from './booking.service';
import { PrismaService } from '../database/prisma.service';

describe('BookingController room types', () => {
  const bookingService = {} as BookingService;

  function controller(prisma: Partial<PrismaService>) {
    return new BookingController(bookingService, prisma as PrismaService);
  }

  it('returns active room types only for verified, fresh, bookable accommodation', async () => {
    const findFirst = jest.fn().mockResolvedValue({ id: 'accommodation-1' });
    const findMany = jest.fn().mockResolvedValue([
      {
        id: 'room-1',
        name: 'Garden Room',
        description: 'Quiet room',
        maxOccupancy: 2,
        maxAdults: 2,
        maxChildren: 0,
        bedConfig: { beds: 1 },
        basePriceMinor: 1250000n,
        currency: 'VND',
        sizeSqm: 28,
        amenities: ['wifi'],
        totalUnits: 3,
      },
    ]);
    const subject = controller({
      accommodation: { findFirst } as never,
      roomType: { findMany } as never,
    });

    const response = await subject.roomTypes('accommodation-1');

    expect(findFirst).toHaveBeenCalledWith({
      where: {
        id: 'accommodation-1',
        status: 'ACTIVE',
        bookability: 'VIVUGO_BOOKABLE',
        verificationStatus: 'VERIFIED',
        freshness: 'FRESH',
        deletedAt: null,
      },
      select: { id: true },
    });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        accommodationId: 'accommodation-1',
        status: 'ACTIVE',
        deletedAt: null,
      }),
    }));
    expect(response).toEqual({
      data: [expect.objectContaining({ id: 'room-1', basePriceMinor: 1250000, sizeSqm: 28 })],
    });
  });

  it('does not query or disclose rooms for an ineligible accommodation', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const findMany = jest.fn();
    const subject = controller({
      accommodation: { findFirst } as never,
      roomType: { findMany } as never,
    });

    await expect(subject.roomTypes('unverified-accommodation')).resolves.toEqual({ data: [] });
    expect(findMany).not.toHaveBeenCalled();
  });
});
