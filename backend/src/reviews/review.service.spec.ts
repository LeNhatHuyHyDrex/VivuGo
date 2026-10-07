import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { ReviewService } from './review.service';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ID = '22222222-2222-4222-8222-222222222222';
const ADMIN_ID = '33333333-3333-4333-8333-333333333333';
const BOOKING_ID = '44444444-4444-4444-8444-444444444444';
const ACCOMMODATION_ID = '55555555-5555-4555-8555-555555555555';
const PARTNER_PROFILE_ID = '66666666-6666-4666-8666-666666666666';
const REVIEW_ID = '77777777-7777-4777-8777-777777777777';

const NOW = new Date('2026-09-20T10:00:00.000Z');

function reviewRow(over: Record<string, unknown> = {}) {
  return {
    id: REVIEW_ID,
    userId: USER_ID,
    accommodationId: ACCOMMODATION_ID,
    bookingId: BOOKING_ID,
    rating: 5,
    title: 'Tuyệt vời',
    body: 'Phòng sạch, gần biển.',
    status: 'PENDING',
    isVerifiedStay: true,
    moderatedBy: null,
    moderatedAt: null,
    moderationNote: null,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
    user: { id: USER_ID, displayName: 'Lan', avatarUrl: null },
    ...over,
  };
}

function createPrismaMock() {
  return {
    accommodation: { findFirst: jest.fn() },
    booking: { findMany: jest.fn(), findUnique: jest.fn() },
    partnerProfile: { findUnique: jest.fn() },
    review: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      aggregate: jest.fn(),
    },
  };
}

describe('ReviewService', () => {
  let prisma: Record<string, any>;
  let reviews: ReviewService;

  beforeEach(() => {
    prisma = createPrismaMock();
    prisma.accommodation.findFirst.mockResolvedValue({ id: ACCOMMODATION_ID, name: 'Son Tra Retreat' });
    prisma.partnerProfile.findUnique.mockResolvedValue(null);
    reviews = new ReviewService(prisma as unknown as PrismaService);
  });

  describe('listForAccommodation', () => {
    it('exposes only PUBLISHED reviews and derives the summary from them', async () => {
      prisma.review.findMany.mockResolvedValue([reviewRow({ status: 'PUBLISHED' })]);
      prisma.review.aggregate.mockResolvedValue({ _avg: { rating: 4.5 }, _count: { _all: 2 } });

      const result = await reviews.listForAccommodation('son-tra-retreat');

      expect(result.summary).toEqual({ avg: 4.5, count: 2 });
      expect(result.data).toHaveLength(1);
      expect(result.data[0]).toMatchObject({ status: 'PUBLISHED', rating: 5 });
      expect(prisma.review.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            accommodationId: ACCOMMODATION_ID,
            status: 'PUBLISHED',
            deletedAt: null,
          }),
        })
      );
    });

    it('resolves by uuid and 404s unknown accommodations', async () => {
      prisma.accommodation.findFirst.mockResolvedValueOnce(null);
      await expect(reviews.listForAccommodation(ACCOMMODATION_ID)).rejects.toThrow(NotFoundException);

      prisma.accommodation.findFirst.mockResolvedValueOnce({ id: ACCOMMODATION_ID, name: 'X' });
      prisma.review.findMany.mockResolvedValue([]);
      prisma.review.aggregate.mockResolvedValue({ _avg: { rating: null }, _count: { _all: 0 } });
      await expect(reviews.listForAccommodation(ACCOMMODATION_ID)).resolves.toMatchObject({
        summary: { avg: 0, count: 0 },
      });
    });
  });

  describe('eligibility', () => {
    it('flags already-reviewed stays and blocks partners reviewing their own property', async () => {
      prisma.booking.findMany.mockResolvedValue([
        {
          id: BOOKING_ID,
          bookingCode: 'VVG-2026-AAAA',
          accommodationId: ACCOMMODATION_ID,
          checkOutDate: new Date('2026-09-10T00:00:00.000Z'),
          completedAt: NOW,
          accommodation: { id: ACCOMMODATION_ID, name: 'Son Tra Retreat', partnerId: null },
        },
        {
          id: '88888888-8888-4888-8888-888888888888',
          bookingCode: 'VVG-2026-BBBB',
          accommodationId: ACCOMMODATION_ID,
          checkOutDate: new Date('2026-09-11T00:00:00.000Z'),
          completedAt: NOW,
          accommodation: { id: ACCOMMODATION_ID, name: 'My Own Hotel', partnerId: PARTNER_PROFILE_ID },
        },
      ]);
      prisma.partnerProfile.findUnique.mockResolvedValue({ id: PARTNER_PROFILE_ID });
      prisma.review.findMany.mockResolvedValue([reviewRow({ status: 'PUBLISHED' })]);

      const result = await reviews.eligibility(USER_ID);

      expect(result[0]).toMatchObject({
        bookingId: BOOKING_ID,
        canReview: false,
        reason: 'ALREADY_REVIEWED',
        existingReview: { id: REVIEW_ID },
      });
      expect(result[1]).toMatchObject({ canReview: false, reason: 'OWN_PROPERTY', existingReview: null });
    });

    it('marks a completed stay with no review and no ownership as reviewable', async () => {
      prisma.booking.findMany.mockResolvedValue([
        {
          id: BOOKING_ID,
          bookingCode: 'VVG-2026-AAAA',
          accommodationId: ACCOMMODATION_ID,
          checkOutDate: new Date('2026-09-10T00:00:00.000Z'),
          completedAt: NOW,
          accommodation: { id: ACCOMMODATION_ID, name: 'Son Tra Retreat', partnerId: null },
        },
      ]);
      prisma.review.findMany.mockResolvedValue([]);

      const [item] = await reviews.eligibility(USER_ID);

      expect(item).toMatchObject({ canReview: true, checkOutDate: '2026-09-10' });
      expect(item.reason).toBeUndefined();
    });

    it('short-circuits when the caller has no completed stays', async () => {
      prisma.booking.findMany.mockResolvedValue([]);
      await expect(reviews.eligibility(USER_ID)).resolves.toEqual([]);
      expect(prisma.partnerProfile.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('create', () => {
    beforeEach(() => {
      prisma.booking.findUnique.mockResolvedValue({
        id: BOOKING_ID,
        userId: USER_ID,
        status: 'COMPLETED',
        accommodationId: ACCOMMODATION_ID,
        accommodation: { id: ACCOMMODATION_ID, partnerId: null },
      });
      prisma.review.findUnique.mockResolvedValue(null);
      prisma.review.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
        reviewRow(data)
      );
    });

    it('creates a PENDING verified-stay review tied to the booking', async () => {
      const created = await reviews.create(USER_ID, {
        bookingId: BOOKING_ID,
        rating: 5,
        title: '  Tuyệt vời  ',
        body: 'Phòng sạch.',
      });

      expect(created).toMatchObject({ status: 'PENDING', isVerifiedStay: true, rating: 5 });
      expect(prisma.review.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: USER_ID,
            bookingId: BOOKING_ID,
            accommodationId: ACCOMMODATION_ID,
            status: 'PENDING',
            isVerifiedStay: true,
            title: 'Tuyệt vời',
          }),
        })
      );
    });

    it('rejects an out-of-range rating before touching the database', async () => {
      await expect(
        reviews.create(USER_ID, { bookingId: BOOKING_ID, rating: 6 })
      ).rejects.toThrow(BadRequestException);
      expect(prisma.booking.findUnique).not.toHaveBeenCalled();
    });

    it('404s another user\u2019s booking instead of leaking its existence', async () => {
      prisma.booking.findUnique.mockResolvedValue({
        id: BOOKING_ID,
        userId: OTHER_ID,
        status: 'COMPLETED',
        accommodationId: ACCOMMODATION_ID,
        accommodation: { id: ACCOMMODATION_ID, partnerId: null },
      });
      await expect(
        reviews.create(USER_ID, { bookingId: BOOKING_ID, rating: 5 })
      ).rejects.toThrow(NotFoundException);
    });

    it('422s a booking that has not completed', async () => {
      prisma.booking.findUnique.mockResolvedValue({
        id: BOOKING_ID,
        userId: USER_ID,
        status: 'CONFIRMED',
        accommodationId: ACCOMMODATION_ID,
        accommodation: { id: ACCOMMODATION_ID, partnerId: null },
      });
      await expect(
        reviews.create(USER_ID, { bookingId: BOOKING_ID, rating: 5 })
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('forbids a partner reviewing their own property', async () => {
      prisma.booking.findUnique.mockResolvedValue({
        id: BOOKING_ID,
        userId: USER_ID,
        status: 'COMPLETED',
        accommodationId: ACCOMMODATION_ID,
        accommodation: { id: ACCOMMODATION_ID, partnerId: PARTNER_PROFILE_ID },
      });
      prisma.partnerProfile.findUnique.mockResolvedValue({ id: PARTNER_PROFILE_ID });
      await expect(
        reviews.create(USER_ID, { bookingId: BOOKING_ID, rating: 5 })
      ).rejects.toThrow(ForbiddenException);
    });

    it('409s a duplicate review for the same booking', async () => {
      prisma.review.findUnique.mockResolvedValue({ id: REVIEW_ID });
      await expect(
        reviews.create(USER_ID, { bookingId: BOOKING_ID, rating: 5 })
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('updateOwn', () => {
    it('sends edited published content back to the moderation queue', async () => {
      prisma.review.findUnique.mockResolvedValue(reviewRow({ status: 'PUBLISHED' }));
      prisma.review.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
        reviewRow({ ...data, status: (data.status as string) ?? 'PUBLISHED' })
      );

      const updated = await reviews.updateOwn(USER_ID, REVIEW_ID, { body: 'Cập nhật sau chuyến đi.' });

      expect(updated.status).toBe('PENDING');
      expect(prisma.review.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: REVIEW_ID },
          data: expect.objectContaining({ status: 'PENDING', moderatedBy: null, moderatedAt: null }),
        })
      );
    });

    it('keeps a pending review pending without a redundant moderation reset', async () => {
      prisma.review.findUnique.mockResolvedValue(reviewRow({ status: 'PENDING' }));
      prisma.review.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
        reviewRow({ ...data })
      );

      await reviews.updateOwn(USER_ID, REVIEW_ID, { rating: 4 });
      const call = prisma.review.update.mock.calls[0][0];
      expect(call.data).not.toHaveProperty('status');
    });

    it('404s a review owned by someone else and 409s a removed review', async () => {
      prisma.review.findUnique.mockResolvedValue(reviewRow({ userId: OTHER_ID }));
      await expect(reviews.updateOwn(USER_ID, REVIEW_ID, { rating: 4 })).rejects.toThrow(
        NotFoundException
      );

      prisma.review.findUnique.mockResolvedValue(reviewRow({ status: 'REMOVED', deletedAt: NOW }));
      await expect(reviews.updateOwn(USER_ID, REVIEW_ID, { rating: 4 })).rejects.toThrow(
        ConflictException
      );
    });
  });

  describe('moderate', () => {
    it('publishes a pending review and records the moderator', async () => {
      prisma.review.findUnique.mockResolvedValue({ id: REVIEW_ID });
      prisma.review.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
        reviewRow({ ...data, accommodation: { name: 'Son Tra Retreat' } })
      );

      const result = await reviews.moderate(REVIEW_ID, ADMIN_ID, 'PUBLISH');

      expect(result).toMatchObject({
        status: 'PUBLISHED',
        moderatedBy: ADMIN_ID,
        accommodationName: 'Son Tra Retreat',
      });
      expect(prisma.review.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: 'PUBLISHED', deletedAt: null }),
        })
      );
    });

    it('requires a note for hide/remove and soft-deletes on remove', async () => {
      prisma.review.findUnique.mockResolvedValue({ id: REVIEW_ID });

      await expect(reviews.moderate(REVIEW_ID, ADMIN_ID, 'HIDE')).rejects.toThrow(
        BadRequestException
      );

      prisma.review.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
        reviewRow({ ...data })
      );
      await reviews.moderate(REVIEW_ID, ADMIN_ID, 'REMOVE', 'Chứa thông tin cá nhân.');
      expect(prisma.review.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'REMOVED',
            moderationNote: 'Chứa thông tin cá nhân.',
          }),
        })
      );
      expect(prisma.review.update.mock.calls[0][0].data.deletedAt).toBeInstanceOf(Date);
    });

    it('404s an unknown review', async () => {
      prisma.review.findUnique.mockResolvedValue(null);
      await expect(reviews.moderate(REVIEW_ID, ADMIN_ID, 'PUBLISH')).rejects.toThrow(
        NotFoundException
      );
    });
  });
});
