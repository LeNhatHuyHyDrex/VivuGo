import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { TripService } from './trip.service';

/** Minimal TripItem row as returned by Prisma (trip_items). */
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
    titleSnapshot: 'Sơn Trà',
    startTime: null,
    note: null,
    ...over,
  };
}

/** Minimal TripDay row as returned by Prisma (trip_days) with nested items. */
function dayRow(over: Record<string, unknown> = {}) {
  return {
    id: 'day-1',
    tripId: 'trip-1',
    dayIndex: 0,
    date: new Date('2026-10-01T00:00:00.000Z'),
    title: null,
    note: null,
    items: [itemRow()],
    ...over,
  };
}

/** Minimal Trip row as returned by Prisma (trips) with the relations TripService loads. */
function tripRow(over: Record<string, unknown> = {}) {
  return {
    id: 'trip-1',
    ownerId: 'user-1',
    title: 'Đà Nẵng cuối tuần',
    destinationSummary: 'Đà Nẵng',
    status: 'DRAFT',
    visibility: 'PRIVATE',
    moderationState: 'NONE',
    publishedAt: null,
    sourceTripId: null,
    sourceTripVersion: null,
    fingerprintVersion: 1,
    createdAt: new Date('2026-09-20T00:00:00.000Z'),
    updatedAt: new Date('2026-09-20T00:00:00.000Z'),
    days: [dayRow()],
    sourceTrip: null,
    ...over,
  };
}

describe('TripService (Prisma-backed)', () => {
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

  describe('create', () => {
    it('persists a private draft and maps rows back to the domain Trip', async () => {
      prisma.trip.create.mockResolvedValue(tripRow());

      const trip = await service.create({
        ownerId: 'user-1',
        title: 'Đà Nẵng cuối tuần',
        destination: 'Đà Nẵng',
        items: [{ id: 'item-1', entityId: 'place-1', kind: 'PLACE', title: 'Sơn Trà', date: '2026-10-01', source: 'USER_EDITED' }],
      });

      expect(prisma.trip.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            ownerId: 'user-1',
            title: 'Đà Nẵng cuối tuần',
            destinationSummary: 'Đà Nẵng',
            status: 'DRAFT',
            visibility: 'PRIVATE',
            moderationState: 'NONE',
          }),
        }),
      );
      const data = prisma.trip.create.mock.calls[0][0].data;
      // Display keys are never trusted as database UUIDs — the link is
      // dropped but the human-readable snapshot survives.
      expect(data.days.create[0].items.create[0]).toEqual(
        expect.objectContaining({ kind: 'PLACE', placeId: null, titleSnapshot: 'Sơn Trà' }),
      );
      expect(trip).toMatchObject({
        id: 'trip-1',
        ownerId: 'user-1',
        visibility: 'PRIVATE',
        status: 'DRAFT',
        moderation: 'NONE',
        fingerprintVersion: 1,
      });
      expect(trip.items).toHaveLength(1);
      expect(trip.items[0]).toMatchObject({ id: 'item-1', kind: 'PLACE', date: '2026-10-01', title: 'Sơn Trà' });
      expect(trip.createdAt).toBe('2026-09-20T00:00:00.000Z');
    });

    it('links catalog rows only for real UUID references', async () => {
      prisma.trip.create.mockResolvedValue(tripRow());

      await service.create({
        ownerId: 'user-1',
        title: 'Huế',
        destination: 'Huế',
        items: [
          { id: 'display-key', entityId: '10cb5a9b-699c-4b0e-8779-b40006761c83', kind: 'PLACE', title: 'Đại Nội', date: '2026-10-13', source: 'AI_GENERATED' },
        ],
      });

      const data = prisma.trip.create.mock.calls[0][0].data;
      expect(data.days.create[0].items.create[0]).toEqual(
        expect.objectContaining({ kind: 'PLACE', placeId: '10cb5a9b-699c-4b0e-8779-b40006761c83' }),
      );
      expect(data.days.create[0].items.create[0].id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
    });

    it('sets placeId to null when candidate UUID does not exist in places table', async () => {
      prisma.trip.create.mockResolvedValue(tripRow());
      prisma.place.findMany.mockResolvedValue([]);

      await service.create({
        ownerId: 'user-1',
        title: 'Đà Nẵng',
        destination: 'Đà Nẵng',
        items: [
          { id: 'custom-spot', entityId: '99999999-9999-9999-9999-999999999999', kind: 'PLACE', title: 'Điểm lạ', date: '2026-10-13', source: 'AI_GENERATED' },
        ],
      });

      const data = prisma.trip.create.mock.calls[0][0].data;
      expect(data.days.create[0].items.create[0]).toEqual(
        expect.objectContaining({ kind: 'PLACE', placeId: null, titleSnapshot: 'Điểm lạ' }),
      );
    });

    it('rejects a trip without owner, title or destination', async () => {
      await expect(service.create({ ownerId: '  ', title: 'x', destination: 'y' })).rejects.toThrow(BadRequestException);
      expect(prisma.trip.create).not.toHaveBeenCalled();
    });
  });

  describe('get', () => {
    it('does not expose private trips to another actor', async () => {
      prisma.trip.findFirst.mockResolvedValue(tripRow());
      await expect(service.get('trip-1', 'other')).rejects.toThrow(ForbiddenException);
    });

    it('allows non-owners to read public trips', async () => {
      prisma.trip.findFirst.mockResolvedValue(tripRow({ visibility: 'PUBLIC' }));
      await expect(service.get('trip-1', 'other')).resolves.toMatchObject({ id: 'trip-1', visibility: 'PUBLIC' });
    });

    it('throws NotFound when the trip is missing or soft-deleted', async () => {
      prisma.trip.findFirst.mockResolvedValue(null);
      await expect(service.get('missing', 'user-1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('lifecycle', () => {
    it('persists a valid status transition', async () => {
      prisma.trip.findFirst.mockResolvedValue(tripRow());
      prisma.trip.update.mockResolvedValue(tripRow({ status: 'PLANNED' }));

      const trip = await service.transition('trip-1', 'user-1', 'PLANNED');

      expect(prisma.trip.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'trip-1' }, data: { status: 'PLANNED' } }),
      );
      expect(trip.status).toBe('PLANNED');
    });

    it('rejects an invalid transition without writing', async () => {
      prisma.trip.findFirst.mockResolvedValue(tripRow());
      await expect(service.transition('trip-1', 'user-1', 'COMPLETED')).rejects.toThrow(BadRequestException);
      expect(prisma.trip.update).not.toHaveBeenCalled();
    });

    it('publishes a trip into PENDING moderation', async () => {
      prisma.trip.findFirst.mockResolvedValue(tripRow());
      prisma.trip.update.mockResolvedValue(tripRow({ visibility: 'PUBLIC', moderationState: 'PENDING' }));

      const trip = await service.publish('trip-1', 'user-1', 'PUBLIC');

      const data = prisma.trip.update.mock.calls[0][0].data;
      expect(data).toMatchObject({ visibility: 'PUBLIC', moderationState: 'PENDING' });
      expect(data.publishedAt).toBeInstanceOf(Date);
      expect(trip.moderation).toBe('PENDING');
    });

    it('refuses to publish a trip without itinerary items', async () => {
      prisma.trip.findFirst.mockResolvedValue(tripRow({ days: [] }));
      await expect(service.publish('trip-1', 'user-1', 'PUBLIC')).rejects.toThrow(BadRequestException);
      expect(prisma.trip.update).not.toHaveBeenCalled();
    });

    it('approves a public trip awaiting moderation', async () => {
      prisma.trip.findFirst.mockResolvedValue(tripRow({ visibility: 'PUBLIC', moderationState: 'PENDING' }));
      prisma.trip.update.mockResolvedValue(tripRow({ visibility: 'PUBLIC', moderationState: 'APPROVED' }));

      const trip = await service.approveModeration('trip-1', 'admin');

      expect(prisma.trip.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { moderationState: 'APPROVED' } }),
      );
      expect(trip.moderation).toBe('APPROVED');
    });

    it('rejects moderation for a non-public trip', async () => {
      prisma.trip.findFirst.mockResolvedValue(tripRow());
      await expect(service.approveModeration('trip-1', 'admin')).rejects.toThrow(BadRequestException);
    });

    it('requires a moderator identity', async () => {
      prisma.trip.findFirst.mockResolvedValue(tripRow({ visibility: 'PUBLIC', moderationState: 'PENDING' }));
      await expect(service.approveModeration('trip-1', '  ')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('queries', () => {
    it('scopes list() to the owner', async () => {
      prisma.trip.findMany.mockResolvedValue([tripRow()]);
      const trips = await service.list('user-1');
      expect(prisma.trip.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { ownerId: 'user-1', deletedAt: null } }),
      );
      expect(trips).toHaveLength(1);
    });

    it('only lists approved public trips in the feed', async () => {
      prisma.trip.findMany.mockResolvedValue([]);
      await service.listPublic();
      expect(prisma.trip.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { visibility: 'PUBLIC', moderationState: 'APPROVED', deletedAt: null } }),
      );
    });

    it('returns derived trip ids from persistence', async () => {
      prisma.trip.findFirst.mockResolvedValue(tripRow());
      prisma.trip.findMany.mockResolvedValue([{ id: 'derived-1' }, { id: 'derived-2' }]);

      const lineage = await service.lineage('trip-1', 'user-1');

      expect(prisma.trip.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { sourceTripId: 'trip-1', deletedAt: null }, select: { id: true } }),
      );
      expect(lineage).toEqual({ sourceTripId: 'trip-1', sourceVersion: 1, derivedTripIds: ['derived-1', 'derived-2'] });
    });
  });

  describe('derive', () => {
    it('persists an independent copy with lineage and reference-only items', async () => {
      prisma.trip.findFirst.mockResolvedValue(
        tripRow({ visibility: 'PUBLIC', moderationState: 'APPROVED', ownerId: 'author-1' }),
      );
      prisma.trip.create.mockResolvedValue(
        tripRow({
          id: 'copy-1',
          ownerId: 'traveler',
          sourceTripId: 'trip-1',
          sourceTripVersion: 1,
          sourceTrip: { title: 'Đà Nẵng cuối tuần', ownerId: 'author-1' },
        }),
      );

      const copy = await service.derive('trip-1', 'traveler');

      const data = prisma.trip.create.mock.calls[0][0].data;
      expect(data).toMatchObject({ ownerId: 'traveler', sourceTripId: 'trip-1', sourceTripVersion: 1, status: 'DRAFT', visibility: 'PRIVATE' });
      expect(data.days.create[0].items.create[0]).toMatchObject({ source: 'REFERENCE_ONLY' });
      expect(data.days.create[0].items.create[0].id).not.toBe('item-1');
      expect(copy).toMatchObject({ id: 'copy-1', sourceTripId: 'trip-1', sourceVersion: 1 });
      expect(copy.derivedFrom).toMatchObject({ sourceTitle: 'Đà Nẵng cuối tuần', sourceOwnerId: 'author-1' });
    });

    it('prevents deriving a private trip owned by someone else', async () => {
      prisma.trip.findFirst.mockResolvedValue(tripRow());
      await expect(service.derive('trip-1', 'stranger')).rejects.toThrow(ForbiddenException);
      expect(prisma.trip.create).not.toHaveBeenCalled();
    });

    it('allows continuing the chain of a derived private copy when its root is approved', async () => {
      prisma.trip.findFirst.mockImplementation(({ where }: any) => {
        if (where.id === 'copy-1') return Promise.resolve(tripRow({ id: 'copy-1', ownerId: 'author-1', visibility: 'PRIVATE', sourceTripId: 'root-1' }));
        return Promise.resolve(tripRow({ id: 'root-1', ownerId: 'author-1', visibility: 'PUBLIC', moderationState: 'APPROVED' }));
      });
      prisma.trip.create.mockResolvedValue(tripRow({ id: 'copy-2', ownerId: 'next', sourceTripId: 'copy-1', sourceTrip: { title: 'x', ownerId: 'author-1' } }));

      const copy = await service.derive('copy-1', 'next');
      expect(copy.sourceTripId).toBe('copy-1');
    });

    it('allows the owner to derive their own private trip', async () => {
      prisma.trip.findFirst.mockResolvedValue(tripRow());
      prisma.trip.create.mockResolvedValue(tripRow({ id: 'copy-1', ownerId: 'user-1', sourceTripId: 'trip-1' }));

      const copy = await service.derive('trip-1', 'user-1');
      expect(copy.sourceTripId).toBe('trip-1');
      expect(copy.ownerId).toBe('user-1');
    });
  });

  describe('customize', () => {
    it('replaces persisted days and applies overrides', async () => {
      prisma.trip.findFirst.mockResolvedValue(tripRow());
      prisma.trip.update.mockResolvedValue(
        tripRow({
          title: 'My Đà Nẵng adventure',
          days: [
            dayRow({
              items: [itemRow({ id: 'item-2', kind: 'ACTIVITY', titleSnapshot: 'Surfing Mỹ Khê' })],
            }),
          ],
        }),
      );

      const customized = await service.customize('trip-1', 'user-1', {
        title: 'My Đà Nẵng adventure',
        removeItemIds: ['item-1'],
        addItems: [{ kind: 'ACTIVITY', title: 'Surfing Mỹ Khê', date: '2026-10-01', source: 'USER_EDITED' }],
      });

      const data = prisma.trip.update.mock.calls[0][0].data;
      expect(data.title).toBe('My Đà Nẵng adventure');
      expect(data.days.deleteMany).toEqual({});
      expect(data.days.create[0].items.create).toHaveLength(1);
      expect(customized.title).toBe('My Đà Nẵng adventure');
    });

    it('rejects a non-owner actor', async () => {
      prisma.trip.findFirst.mockResolvedValue(tripRow());
      await expect(service.customize('trip-1', 'wrong-person', { title: 'Hack' })).rejects.toThrow(ForbiddenException);
      expect(prisma.trip.update).not.toHaveBeenCalled();
    });
  });

  describe('proposeAiCustomization', () => {
    it('filters items by removed kind without persisting', async () => {
      prisma.trip.findFirst.mockResolvedValue(
        tripRow({
          days: [
            dayRow({
              items: [
                itemRow({ id: 'a', kind: 'PLACE' }),
                itemRow({ id: 'b', kind: 'RESTAURANT', restaurantId: 'rest-1' }),
              ],
            }),
          ],
        }),
      );

      const proposal = await service.proposeAiCustomization('trip-1', 'user-1', { removeKinds: ['RESTAURANT'] });

      expect(proposal.proposedItems).toHaveLength(1);
      expect(proposal.proposedItems[0].kind).toBe('PLACE');
      expect(prisma.trip.update).not.toHaveBeenCalled();
    });
  });

  describe('fingerprint', () => {
    it('is stable for reordered items', async () => {
      const first = tripRow({
        days: [dayRow({ items: [itemRow({ id: 'a', kind: 'PLACE' }), itemRow({ id: 'b', kind: 'RESTAURANT', orderIndex: 1, restaurantId: 'rest-1' })] })],
      });
      const reordered = tripRow({
        days: [dayRow({ items: [itemRow({ id: 'b', kind: 'RESTAURANT', orderIndex: 0, restaurantId: 'rest-1' }), itemRow({ id: 'a', kind: 'PLACE', orderIndex: 1 })] })],
      });

      prisma.trip.findFirst.mockResolvedValueOnce(first);
      const firstFingerprint = await service.fingerprint('trip-1', 'user-1');
      prisma.trip.findFirst.mockResolvedValueOnce(reordered);
      const secondFingerprint = await service.fingerprint('trip-1', 'user-1');

      expect(firstFingerprint.version).toBe(1);
      expect(firstFingerprint.hash).toMatch(/^[a-f0-9]{64}$/);
      expect(secondFingerprint).toEqual(firstFingerprint);
    });
  });
});
