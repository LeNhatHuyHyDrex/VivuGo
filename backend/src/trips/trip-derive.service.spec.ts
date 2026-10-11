import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { TripService } from './trip.service';

function itemRow(over: Record<string, unknown> = {}) {
  return {
    id: 'item-1',
    tripDayId: 'day-1',
    orderIndex: 0,
    kind: 'PLACE',
    source: 'USER_EDITED',
    placeId: null,
    restaurantId: null,
    accommodationId: null,
    titleSnapshot: 'Bà Nà Hills',
    startTime: null,
    note: null,
    ...over,
  };
}

function tripRow(over: Record<string, unknown> = {}) {
  return {
    id: 'source-1',
    ownerId: 'author-1',
    title: 'Đà Nẵng 3 ngày',
    destinationSummary: 'Đà Nẵng',
    status: 'DRAFT',
    visibility: 'PUBLIC',
    moderationState: 'APPROVED',
    publishedAt: null,
    sourceTripId: null,
    sourceTripVersion: null,
    fingerprintVersion: 1,
    createdAt: new Date('2026-09-20T00:00:00.000Z'),
    updatedAt: new Date('2026-09-20T00:00:00.000Z'),
    days: [
      {
        id: 'day-1',
        tripId: 'source-1',
        dayIndex: 0,
        date: new Date('2026-10-12T00:00:00.000Z'),
        title: null,
        note: null,
        items: [
          itemRow({ id: 'item-1', kind: 'PLACE', titleSnapshot: 'Bà Nà Hills' }),
          itemRow({ id: 'item-2', kind: 'RESTAURANT', orderIndex: 1, titleSnapshot: 'Mì Quảng', restaurantId: 'rest-1' }),
        ],
      },
    ],
    sourceTrip: null,
    ...over,
  };
}

describe('TripService — derive/customize/lineage (Prisma-backed)', () => {
  let prisma: Record<string, any>;
  let service: TripService;

  beforeEach(() => {
    prisma = {
      trip: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      place: {
        findMany: jest.fn().mockImplementation(({ where }) =>
          Promise.resolve((where?.id?.in ?? []).map((id: string) => ({ id }))),
        ),
      },
      restaurant: {
        findMany: jest.fn().mockImplementation(({ where }) =>
          Promise.resolve((where?.id?.in ?? []).map((id: string) => ({ id }))),
        ),
      },
      accommodation: {
        findMany: jest.fn().mockImplementation(({ where }) =>
          Promise.resolve((where?.id?.in ?? []).map((id: string) => ({ id }))),
        ),
      },
    };
    service = new TripService(prisma as unknown as PrismaService);
  });

  it('derive creates an independent copy with full lineage metadata', async () => {
    prisma.trip.findFirst.mockResolvedValue(tripRow());
    prisma.trip.create.mockResolvedValue(
      tripRow({
        id: 'derived-1',
        ownerId: 'traveler-a',
        title: 'Đà Nẵng 3 ngày — bản của tôi',
        status: 'DRAFT',
        visibility: 'PRIVATE',
        moderationState: 'NONE',
        sourceTripId: 'source-1',
        sourceTripVersion: 1,
        sourceTrip: { title: 'Đà Nẵng 3 ngày', ownerId: 'author-1' },
      }),
    );

    const derived = await service.derive('source-1', 'traveler-a');

    expect(derived.ownerId).toBe('traveler-a');
    expect(derived.id).not.toBe('source-1');
    expect(derived.sourceTripId).toBe('source-1');
    expect(derived.sourceVersion).toBe(1);
    expect(derived.derivedFrom?.sourceTitle).toBe('Đà Nẵng 3 ngày');
    expect(derived.derivedFrom?.sourceOwnerId).toBe('author-1');
    expect(derived.derivedFrom?.derivedAt).toBeTruthy();

    expect(derived.status).toBe('DRAFT');
    expect(derived.visibility).toBe('PRIVATE');
    expect(derived.moderation).toBe('NONE');

    const data = prisma.trip.create.mock.calls[0][0].data;
    expect(data.days.create[0].items.create).toHaveLength(2);
    expect(data.days.create[0].items.create.every((i: any) => i.source === 'REFERENCE_ONLY')).toBe(true);
    // Derived items are deep copies with fresh ids, not the source ids.
    expect(data.days.create[0].items.create[0].id).not.toBe('item-1');
    // The source row is never updated while deriving.
    expect(prisma.trip.update).not.toHaveBeenCalled();
  });

  it('prevents deriving a private trip by non-owner', async () => {
    prisma.trip.findFirst.mockResolvedValue(tripRow({ visibility: 'PRIVATE', moderationState: 'NONE' }));
    await expect(service.derive('source-1', 'stranger')).rejects.toThrow(ForbiddenException);
    expect(prisma.trip.create).not.toHaveBeenCalled();
  });

  it('allows owner to derive their own private trip', async () => {
    prisma.trip.findFirst.mockResolvedValue(tripRow({ ownerId: 'me', visibility: 'PRIVATE', moderationState: 'NONE' }));
    prisma.trip.create.mockResolvedValue(
      tripRow({ id: 'copy-1', ownerId: 'me', sourceTripId: 'source-1', sourceTrip: { title: 'Đà Nẵng 3 ngày', ownerId: 'me' } }),
    );

    const copy = await service.derive('source-1', 'me');
    expect(copy.sourceTripId).toBe('source-1');
    expect(copy.ownerId).toBe('me');
  });

  it('customize applies overrides without touching source', async () => {
    prisma.trip.findFirst.mockResolvedValue(
      tripRow({
        id: 'derived-1',
        ownerId: 'traveler-b',
        title: 'Đà Nẵng 3 ngày — bản của tôi',
        visibility: 'PRIVATE',
        moderationState: 'NONE',
        sourceTripId: 'source-1',
        sourceTripVersion: 1,
      }),
    );
    prisma.trip.update.mockResolvedValue(
      tripRow({
        id: 'derived-1',
        ownerId: 'traveler-b',
        title: 'My Đà Nẵng adventure',
        visibility: 'PRIVATE',
        moderationState: 'NONE',
        sourceTripId: 'source-1',
        sourceTripVersion: 1,
        days: [
          {
            id: 'day-1',
            tripId: 'derived-1',
            dayIndex: 0,
            date: new Date('2026-10-12T00:00:00.000Z'),
            title: null,
            note: null,
            items: [
              itemRow({ id: 'item-2', kind: 'RESTAURANT', titleSnapshot: 'Mì Quảng', restaurantId: 'rest-1' }),
              itemRow({ id: 'new-1', kind: 'ACTIVITY', orderIndex: 1, titleSnapshot: 'Surfing Mỹ Khê' }),
            ],
          },
        ],
      }),
    );

    const customized = await service.customize('derived-1', 'traveler-b', {
      title: 'My Đà Nẵng adventure',
      removeItemIds: ['item-1'],
      addItems: [{ kind: 'ACTIVITY', title: 'Surfing Mỹ Khê', date: '2026-10-12', source: 'USER_EDITED' }],
    });

    expect(customized.title).toBe('My Đà Nẵng adventure');
    expect(customized.items.find((i) => i.title === 'Bà Nà Hills')).toBeUndefined();
    expect(customized.items.find((i) => i.title === 'Mì Quảng')).toBeDefined();
    expect(customized.items.find((i) => i.title === 'Surfing Mỹ Khê')).toBeDefined();

    // Customize only updates the target trip, never the source.
    expect(prisma.trip.update).toHaveBeenCalledTimes(1);
    expect(prisma.trip.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'derived-1' } }));
  });

  it('customize rejects non-owner actor', async () => {
    prisma.trip.findFirst.mockResolvedValue(tripRow({ id: 'derived-1', ownerId: 'traveler-c', visibility: 'PRIVATE' }));
    await expect(service.customize('derived-1', 'wrong-person', { title: 'Hack' })).rejects.toThrow(ForbiddenException);
    expect(prisma.trip.update).not.toHaveBeenCalled();
  });

  it('tracks derivation chain across multiple generations', async () => {
    prisma.trip.findFirst.mockImplementation(({ where }: any) => {
      if (where.id === 'gen-1') {
        return Promise.resolve(tripRow({ id: 'gen-1', ownerId: 'user-a', title: 'Đà Nẵng 3 ngày — bản của tôi', visibility: 'PRIVATE', moderationState: 'NONE', sourceTripId: 'source-1', sourceTripVersion: 1 }));
      }
      return Promise.resolve(tripRow());
    });
    prisma.trip.create.mockResolvedValue(
      tripRow({ id: 'gen-2', ownerId: 'user-b', sourceTripId: 'gen-1', sourceTrip: { title: 'Đà Nẵng 3 ngày — bản của tôi', ownerId: 'user-a' } }),
    );

    const gen2 = await service.derive('gen-1', 'user-b');

    expect(gen2.sourceTripId).toBe('gen-1');
    expect(gen2.derivedFrom?.sourceTitle).toBe('Đà Nẵng 3 ngày — bản của tôi');
    // Deriving only ever writes the new copy.
    expect(prisma.trip.update).not.toHaveBeenCalled();
  });
});
