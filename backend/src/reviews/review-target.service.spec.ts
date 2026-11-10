import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { ReviewService } from './review.service';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const PLACE_ID = '55555555-5555-4555-8555-555555555551';
const RESTAURANT_ID = '55555555-5555-4555-8555-555555555552';
const ACCOMMODATION_ID = '55555555-5555-4555-8555-555555555553';
const BOOKING_ID = '44444444-4444-4444-8444-444444444444';
const NOW = new Date('2026-09-20T10:00:00.000Z');

function row(over: Record<string, unknown> = {}) {
  return {
    id: 'review-1',
    userId: USER_ID,
    accommodationId: null,
    placeId: null,
    restaurantId: null,
    bookingId: null,
    rating: 4,
    title: 'Hay',
    body: null,
    status: 'PENDING',
    isVerifiedStay: false,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
    user: { id: USER_ID, displayName: 'Lan', avatarUrl: null },
    ...over,
  };
}

describe('ReviewService target reviews', () => {
  let prisma: Record<string, any>;
  let reviews: ReviewService;

  beforeEach(() => {
    prisma = {
      place: { findFirst: jest.fn().mockResolvedValue({ id: PLACE_ID, name: 'Ba Na Hills' }) },
      restaurant: {
        findFirst: jest.fn().mockResolvedValue({ id: RESTAURANT_ID, name: 'Bun Cha', partnerId: null }),
      },
      accommodation: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: ACCOMMODATION_ID, name: 'Retreat', partnerId: null }),
      },
      booking: { findMany: jest.fn().mockResolvedValue([]) },
      partnerProfile: { findUnique: jest.fn().mockResolvedValue(null) },
      review: {
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockImplementation(async ({ data }) => row(data)),
        aggregate: jest.fn().mockResolvedValue({ _avg: { rating: 4 }, _count: { _all: 1 } }),
      },
    };
    reviews = new ReviewService(prisma as unknown as PrismaService);
  });

  it('creates a PENDING place review by slug without a booking', async () => {
    const result = await reviews.createForTarget(USER_ID, {
      targetType: 'PLACE',
      targetId: 'ba-na-hills',
      rating: 4,
      title: 'Hay',
    });

    expect(prisma.place.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { slug: 'ba-na-hills', deletedAt: null } })
    );
    expect(prisma.review.create.mock.calls[0][0].data).toMatchObject({
      placeId: PLACE_ID,
      restaurantId: null,
      accommodationId: null,
      bookingId: null,
      status: 'PENDING',
      isVerifiedStay: false,
    });
    expect(result).toMatchObject({ placeId: PLACE_ID, isVerifiedStay: false });
  });

  it('creates a restaurant review by uuid', async () => {
    await reviews.createForTarget(USER_ID, {
      targetType: 'RESTAURANT',
      targetId: RESTAURANT_ID,
      rating: 5,
    });
    expect(prisma.restaurant.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: RESTAURANT_ID, deletedAt: null } })
    );
    expect(prisma.review.create.mock.calls[0][0].data).toMatchObject({ restaurantId: RESTAURANT_ID });
  });

  it('rejects a duplicate review with 409', async () => {
    prisma.review.findFirst.mockResolvedValue({ id: 'existing' });
    await expect(
      reviews.createForTarget(USER_ID, { targetType: 'PLACE', targetId: PLACE_ID, rating: 4 })
    ).rejects.toThrow(ConflictException);
    expect(prisma.review.create).not.toHaveBeenCalled();
  });

  it('maps a unique-index race (P2002) to 409', async () => {
    prisma.review.create.mockRejectedValue({ code: 'P2002' });
    await expect(
      reviews.createForTarget(USER_ID, { targetType: 'PLACE', targetId: PLACE_ID, rating: 4 })
    ).rejects.toThrow(ConflictException);
  });

  it('404s an unknown target and validates rating', async () => {
    prisma.place.findFirst.mockResolvedValue(null);
    await expect(
      reviews.createForTarget(USER_ID, { targetType: 'PLACE', targetId: 'nope', rating: 4 })
    ).rejects.toThrow(NotFoundException);
    await expect(
      reviews.createForTarget(USER_ID, { targetType: 'PLACE', targetId: PLACE_ID, rating: 6 })
    ).rejects.toThrow('Rating');
  });

  it('flags accommodation reviews as verified when a completed/paid booking exists', async () => {
    prisma.booking.findMany.mockResolvedValue([
      { id: BOOKING_ID, status: 'COMPLETED' },
      { id: 'b2', status: 'PAID' },
    ]);
    const result = await reviews.createForTarget(USER_ID, {
      targetType: 'ACCOMMODATION',
      targetId: 'retreat',
      rating: 5,
    });
    expect(prisma.review.create.mock.calls[0][0].data).toMatchObject({
      accommodationId: ACCOMMODATION_ID,
      bookingId: BOOKING_ID,
      isVerifiedStay: true,
    });
    expect(result.isVerifiedStay).toBe(true);
  });

  it('leaves accommodation reviews unverified without a matching booking', async () => {
    await reviews.createForTarget(USER_ID, {
      targetType: 'ACCOMMODATION',
      targetId: ACCOMMODATION_ID,
      rating: 3,
    });
    expect(prisma.review.create.mock.calls[0][0].data).toMatchObject({
      isVerifiedStay: false,
      bookingId: null,
    });
  });

  it('blocks partners from reviewing their own restaurant', async () => {
    prisma.restaurant.findFirst.mockResolvedValue({ id: RESTAURANT_ID, name: 'X', partnerId: 'p1' });
    prisma.partnerProfile.findUnique.mockResolvedValue({ id: 'p1' });
    await expect(
      reviews.createForTarget(USER_ID, { targetType: 'RESTAURANT', targetId: RESTAURANT_ID, rating: 4 })
    ).rejects.toThrow(ForbiddenException);
  });

  it('lists only PUBLISHED reviews for a place', async () => {
    prisma.review.findMany.mockResolvedValue([row({ placeId: PLACE_ID, status: 'PUBLISHED' })]);
    const result = await reviews.listForTarget('PLACE', PLACE_ID);
    expect(result.summary).toEqual({ avg: 4, count: 1 });
    expect(prisma.review.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { placeId: PLACE_ID, status: 'PUBLISHED', deletedAt: null },
      })
    );
  });

  it('listMine returns own reviews with their target', async () => {
    prisma.review.findMany.mockResolvedValue([
      row({ placeId: PLACE_ID, place: { id: PLACE_ID, name: 'Ba Na Hills', slug: 'ba-na-hills' } }),
      row({
        id: 'r2',
        accommodationId: ACCOMMODATION_ID,
        accommodation: { id: ACCOMMODATION_ID, name: 'Retreat', slug: 'retreat' },
      }),
    ]);
    const result = await reviews.listMine(USER_ID);
    expect(prisma.review.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER_ID, deletedAt: null } })
    );
    expect(result[0].target).toEqual({
      type: 'PLACE',
      id: PLACE_ID,
      name: 'Ba Na Hills',
      slug: 'ba-na-hills',
    });
    expect(result[1].target).toMatchObject({ type: 'ACCOMMODATION', slug: 'retreat' });
  });
});
