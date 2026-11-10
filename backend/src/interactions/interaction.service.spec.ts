import { BadRequestException, HttpException } from '@nestjs/common';
import { BookingService } from '../booking/booking.service';
import { PrismaService } from '../database/prisma.service';
import { ProfileService } from '../profile/profile.service';
import { RestaurantService, vnToday } from '../restaurants/restaurant.service';
import { ReviewService } from '../reviews/review.service';
import { TripService } from '../trips/trip.service';
import { InteractionService } from './interaction.service';

const USER = '11111111-1111-4111-8111-111111111111';
const PLACE = '55555555-5555-4555-8555-555555555551';
const REST = '55555555-5555-4555-8555-555555555552';
const ACC = '55555555-5555-4555-8555-555555555553';

function makePrisma() {
  return {
    place: { findMany: jest.fn().mockResolvedValue([{ id: PLACE, slug: 'ba-na' }]) },
    restaurant: { findMany: jest.fn().mockResolvedValue([{ id: REST, slug: 'bun-cha' }]) },
    accommodation: { findMany: jest.fn().mockResolvedValue([{ id: ACC, slug: 'retreat' }]) },
    userInteraction: {
      createMany: jest.fn().mockResolvedValue({ count: 1 }),
      groupBy: jest.fn().mockResolvedValue([
        { event: 'impression', _count: { _all: 5 } },
        { event: 'survey_like', _count: { _all: 9 } },
      ]),
      count: jest.fn().mockResolvedValue(14),
    },
    $queryRaw: jest
      .fn()
      .mockResolvedValueOnce([{ day: new Date('2026-11-09T00:00:00Z'), count: BigInt(14) }])
      .mockResolvedValueOnce([{ count: BigInt(3) }]),
  };
}

describe('InteractionService', () => {
  let prisma: ReturnType<typeof makePrisma>;
  let service: InteractionService;

  beforeEach(() => {
    prisma = makePrisma();
    service = new InteractionService(prisma as unknown as PrismaService);
  });

  it('resolves UUIDs and slugs, stores rows and drops unknown entities with a count', async () => {
    const result = await service.recordFromClient(USER, [
      { entityType: 'PLACE', entityId: 'ba-na', event: 'impression', surface: 'home', context: { city: 'Da Nang' }, clientEventId: 'a1' },
      { entityType: 'restaurant', entityId: REST, event: 'view_detail' },
      { entityType: 'PLACE', entityId: 'does-not-exist', event: 'dismiss' },
    ]);
    expect(result).toEqual({ accepted: 2, dropped: 1 });
    const call = prisma.userInteraction.createMany.mock.calls[0][0];
    expect(call.skipDuplicates).toBe(true);
    expect(call.data).toHaveLength(2);
    expect(call.data[0]).toMatchObject({ userId: USER, entityType: 'PLACE', entityId: PLACE, event: 'impression', clientEventId: 'a1' });
    expect(call.data[1]).toMatchObject({ entityType: 'RESTAURANT', entityId: REST, clientEventId: null });
  });

  it('is idempotent on (user, client_event_id) through createMany skipDuplicates', async () => {
    prisma.userInteraction.createMany.mockResolvedValue({ count: 0 });
    const event = { entityType: 'PLACE', entityId: PLACE, event: 'impression', clientEventId: 'same' };
    await service.recordFromClient(USER, [event]);
    const second = await service.recordFromClient(USER, [event]);
    expect(second.accepted).toBe(1);
    expect(prisma.userInteraction.createMany).toHaveBeenCalledTimes(2);
    expect(prisma.userInteraction.createMany.mock.calls[1][0].skipDuplicates).toBe(true);
  });

  it.each(['impression', 'view_detail', 'dismiss', 'survey_like', 'survey_dislike'])('accepts client event %s', async (event) => {
    await expect(service.recordFromClient(USER, [{ entityType: 'PLACE', entityId: PLACE, event }])).resolves.toEqual({ accepted: 1, dropped: 0 });
  });

  it.each(['favorite', 'unfavorite', 'add_to_trip', 'remove_from_trip', 'book', 'reserve', 'review_positive', 'review_negative'])(
    'rejects server-only event %s from clients',
    async (event) => {
      await expect(service.recordFromClient(USER, [{ entityType: 'PLACE', entityId: PLACE, event }])).rejects.toBeInstanceOf(BadRequestException);
    }
  );

  it('rejects unknown events, bad entity types, empty or oversized batches and oversized context', async () => {
    const base = { entityType: 'PLACE', entityId: PLACE, event: 'impression' };
    await expect(service.recordFromClient(USER, [{ ...base, event: 'hack' }])).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.recordFromClient(USER, [{ ...base, entityType: 'TRIP' }])).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.recordFromClient(USER, [])).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.recordFromClient(USER, Array(51).fill(base))).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.recordFromClient(USER, [{ ...base, context: { x: 'y'.repeat(3000) } }])).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.userInteraction.createMany).not.toHaveBeenCalled();
  });

  it('rate-limits a user to 300 events per window (429)', async () => {
    const batch = Array(50).fill({ entityType: 'PLACE', entityId: PLACE, event: 'impression' });
    for (let i = 0; i < 6; i += 1) await service.recordFromClient(USER, batch);
    await expect(service.recordFromClient(USER, batch)).rejects.toBeInstanceOf(HttpException);
    await expect(service.recordFromClient('other-user', batch)).resolves.toBeDefined();
  });

  it('track never throws, even when the database fails', async () => {
    prisma.userInteraction.createMany.mockRejectedValue(new Error('db down'));
    expect(() => service.track(USER, 'PLACE', PLACE, 'favorite')).not.toThrow();
    await new Promise((resolve) => setImmediate(resolve));
    prisma.place.findMany.mockImplementation(() => {
      throw new Error('sync boom');
    });
    expect(() => service.track(USER, 'PLACE', PLACE, 'favorite')).not.toThrow();
  });

  it('stats aggregates events, days and distinct users', async () => {
    const stats = await service.stats();
    expect(stats).toEqual({
      total: 14,
      distinctUsers: 3,
      byEvent: [
        { event: 'survey_like', count: 9 },
        { event: 'impression', count: 5 },
      ],
      byDay: [{ day: '2026-11-09', count: 14 }],
    });
  });
});

describe('server-side interaction hooks', () => {
  const track = () => ({ track: jest.fn() });

  it('profile: favorite fires once on a new favorite, not on a repeat; unfavorite only if deleted', async () => {
    const interactions = track();
    const prisma: Record<string, any> = {
      favorite: {
        findUnique: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ userId: USER }),
        upsert: jest.fn().mockResolvedValue({ entityType: 'PLACE', entityId: PLACE, createdAt: new Date() }),
        deleteMany: jest.fn().mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 }),
      },
    };
    const svc = new ProfileService(prisma as unknown as PrismaService, interactions as unknown as InteractionService);
    await svc.addFavorite(USER, 'PLACE', PLACE);
    await svc.addFavorite(USER, 'PLACE', PLACE);
    expect(interactions.track).toHaveBeenCalledTimes(1);
    expect(interactions.track).toHaveBeenCalledWith(USER, 'PLACE', PLACE, 'favorite');
    await svc.removeFavorite(USER, 'PLACE', PLACE);
    await svc.removeFavorite(USER, 'PLACE', PLACE);
    expect(interactions.track).toHaveBeenCalledTimes(2);
    expect(interactions.track).toHaveBeenLastCalledWith(USER, 'PLACE', PLACE, 'unfavorite');
  });

  describe('reviews', () => {
    function reviewService(interactions: unknown) {
      const prisma: Record<string, any> = {
        place: { findFirst: jest.fn().mockResolvedValue({ id: PLACE, name: 'Ba Na' }) },
        partnerProfile: { findUnique: jest.fn().mockResolvedValue(null) },
        review: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({}),
        },
      };
      const svc = new ReviewService(prisma as unknown as PrismaService, interactions as InteractionService);
      jest.spyOn(svc as any, 'toView').mockReturnValue({});
      return svc;
    }

    it.each([
      [5, 'review_positive'],
      [4, 'review_positive'],
      [2, 'review_negative'],
      [1, 'review_negative'],
    ])('rating %i logs %s once', async (rating, event) => {
      const interactions = track();
      await reviewService(interactions).createForTarget(USER, { targetType: 'PLACE', targetId: PLACE, rating });
      expect(interactions.track).toHaveBeenCalledTimes(1);
      expect(interactions.track).toHaveBeenCalledWith(USER, 'PLACE', PLACE, event, { rating });
    });

    it('rating 3 logs nothing', async () => {
      const interactions = track();
      await reviewService(interactions).createForTarget(USER, { targetType: 'PLACE', targetId: PLACE, rating: 3 });
      expect(interactions.track).not.toHaveBeenCalled();
    });
  });

  it('restaurants: reserve logs one reserve event', async () => {
    const interactions = track();
    const tx = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      tableReservation: {
        aggregate: jest.fn().mockResolvedValue({ _sum: { partySize: 0 } }),
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: 'r1', ...data, partnerNote: null, decidedAt: null, createdAt: new Date(), restaurant: { name: 'Q' } })
        ),
      },
    };
    const prisma: Record<string, any> = {
      restaurant: {
        findFirst: jest.fn().mockResolvedValue({
          id: REST, slug: 'q', name: 'Q', status: 'ACTIVE', partnerStatus: 'ACTIVE', partnerId: 'p',
          reservationSettings: { enabled: true, slots: ['18:00'], seatsPerSlot: 10, maxPartySize: 6, daysAhead: 30, minNoticeHours: 0 },
        }),
      },
      partnerProfile: { findUnique: jest.fn().mockResolvedValue({ id: 'p', status: 'ACTIVE' }) },
      mediaAsset: { count: jest.fn().mockResolvedValue(1) },
      $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
    };
    const svc = new RestaurantService(prisma as unknown as PrismaService, undefined, interactions as unknown as InteractionService);
    const date = new Date(new Date(`${vnToday()}T00:00:00Z`).getTime() + 86_400_000).toISOString().slice(0, 10);
    await svc.reserve(REST, USER, { date, time: '18:00', partySize: 2, guestName: 'Lan', guestPhone: '0905111222' });
    expect(interactions.track).toHaveBeenCalledTimes(1);
    expect(interactions.track).toHaveBeenCalledWith(USER, 'RESTAURANT', REST, 'reserve');
  });

  it('booking: create logs one book event; a replay logs none', async () => {
    const interactions = track();
    const svc = new BookingService({ $transaction: jest.fn().mockResolvedValue({ accommodationId: ACC }) } as unknown as PrismaService, undefined, interactions as unknown as InteractionService);
    jest.spyOn(svc as any, 'toDomain').mockReturnValue({});
    const replay = jest.spyOn(svc as any, 'replay').mockResolvedValueOnce(null).mockResolvedValueOnce({ replayed: true });
    const input = { userId: USER } as never;
    await svc.create(input, 'k1');
    await svc.create(input, 'k1');
    expect(replay).toHaveBeenCalledTimes(2);
    expect(interactions.track).toHaveBeenCalledTimes(1);
    expect(interactions.track).toHaveBeenCalledWith(USER, 'ACCOMMODATION', ACC, 'book');
  });

  describe('trips', () => {
    const P1 = '10cb5a9b-699c-4b0e-8779-b40006761c83';
    const P2 = '20cb5a9b-699c-4b0e-8779-b40006761c83';
    function tripService(interactions: unknown) {
      const echo = jest.fn().mockImplementation(({ where }) => Promise.resolve((where?.id?.in ?? []).map((id: string) => ({ id }))));
      const prisma: Record<string, any> = {
        trip: { create: jest.fn().mockResolvedValue({}), update: jest.fn().mockResolvedValue({}) },
        place: { findMany: echo },
        restaurant: { findMany: jest.fn().mockResolvedValue([]) },
        accommodation: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const svc = new TripService(prisma as unknown as PrismaService, undefined, interactions as InteractionService);
      jest.spyOn(svc as any, 'toDomain').mockReturnValue({});
      return svc;
    }
    const item = (id: string, entityId: string, kind = 'PLACE') => ({ id, entityId, kind, title: 't', date: '2026-10-01', source: 'USER_EDITED' }) as never;

    it('create logs add_to_trip once per catalog item (not for ACTIVITY items)', async () => {
      const interactions = track();
      await tripService(interactions).create({
        ownerId: USER, title: 'T', destination: 'D',
        items: [item('a', P1), item('b', P2), item('c', P1, 'ACTIVITY')],
      });
      expect(interactions.track).toHaveBeenCalledTimes(2);
      expect(interactions.track).toHaveBeenCalledWith(USER, 'PLACE', P1, 'add_to_trip');
      expect(interactions.track).toHaveBeenCalledWith(USER, 'PLACE', P2, 'add_to_trip');
    });

    it('customize logs only the diff (one add, one remove)', async () => {
      const interactions = track();
      const svc = tripService(interactions);
      jest.spyOn(svc, 'get').mockResolvedValue({ id: 't', ownerId: USER, title: 'T', items: [item('a', P1)], days: [] } as never);
      await svc.customize('t', USER, { removeItemIds: ['a'], addItems: [item('n', P2)] } as never);
      expect(interactions.track).toHaveBeenCalledTimes(2);
      expect(interactions.track).toHaveBeenCalledWith(USER, 'PLACE', P2, 'add_to_trip');
      expect(interactions.track).toHaveBeenCalledWith(USER, 'PLACE', P1, 'remove_from_trip');
    });
  });

  it('failure isolation: a failing interaction store does not break the favorite', async () => {
    const failing = new InteractionService({
      place: { findMany: jest.fn().mockRejectedValue(new Error('db down')) },
    } as unknown as PrismaService);
    const prisma: Record<string, any> = {
      favorite: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue({ entityType: 'PLACE', entityId: PLACE, createdAt: new Date() }),
      },
    };
    const svc = new ProfileService(prisma as unknown as PrismaService, failing);
    await expect(svc.addFavorite(USER, 'PLACE', PLACE)).resolves.toMatchObject({ entityId: PLACE });
    await new Promise((resolve) => setImmediate(resolve));
  });
});
