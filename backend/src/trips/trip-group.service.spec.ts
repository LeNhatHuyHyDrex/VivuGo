import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { TripGroupService } from './trip-group.service';
import { TripService } from './trip.service';
import { Trip } from './trip.types';

function makeTrip(over: Partial<Trip> = {}): Trip {
  return {
    id: 'source-1',
    ownerId: 'author-1',
    title: 'Đà Nẵng 3 ngày',
    destination: 'Đà Nẵng',
    status: 'DRAFT',
    visibility: 'PUBLIC',
    moderation: 'APPROVED',
    items: [
      { id: 'item-1', entityId: 'place-ba-na', kind: 'PLACE', title: 'Bà Nà Hills', date: '2026-10-12', source: 'USER_EDITED' },
      { id: 'item-2', entityId: 'rest-mi-quang', kind: 'RESTAURANT', title: 'Mì Quảng', date: '2026-10-12', source: 'AI_GENERATED' },
    ],
    fingerprintVersion: 1,
    createdAt: '2026-09-20T00:00:00.000Z',
    updatedAt: '2026-09-20T00:00:00.000Z',
    ...over,
  };
}

describe('TripGroupService — fingerprint/grouping/verified (Prisma-backed TripService)', () => {
  let trips: { get: jest.Mock; fingerprint: jest.Mock };
  let groups: TripGroupService;

  /** Canonical fingerprint hashes: same items → same hash. */
  const hashByTrip: Record<string, string> = {
    'source-1': 'hash-canonical-a',
    'derived-1': 'hash-canonical-a',
    'other-1': 'hash-canonical-b',
  };

  beforeEach(() => {
    trips = {
      get: jest.fn().mockResolvedValue(makeTrip()),
      fingerprint: jest.fn().mockImplementation((tripId: string) =>
        Promise.resolve({ version: 1 as const, hash: hashByTrip[tripId] ?? 'hash-canonical-x' }),
      ),
    };
    groups = new TripGroupService(trips as unknown as TripService);
  });

  it('delegates fingerprint to TripService (version 1)', async () => {
    const fp = await groups.fingerprint('source-1', 'author-1');
    expect(trips.fingerprint).toHaveBeenCalledWith('source-1', 'author-1');
    expect(fp.version).toBe(1);
    expect(fp.hash).toBe('hash-canonical-a');
  });

  it('two trips with identical canonical items join the same group', async () => {
    const g1 = await groups.attachToGroup('source-1', 'author-1');
    const g2 = await groups.attachToGroup('derived-1', 'traveler-a');
    // Same fingerprint → same group
    expect(g2.id).toBe(g1.id);
    expect([...g1.tripIds].sort()).toEqual(['derived-1', 'source-1']);
  });

  it('trips with different items end up in different groups', async () => {
    const g1 = await groups.attachToGroup('source-1', 'author-1');
    const g2 = await groups.attachToGroup('other-1', 'author-2');
    expect(g2.id).not.toBe(g1.id);
  });

  it('getGroupForTrip returns group and throws for ungrouped trip', async () => {
    await groups.attachToGroup('source-1', 'author-1');
    const group = await groups.getGroupForTrip('source-1', 'author-1');
    expect(group.tripIds.has('source-1')).toBe(true);
    // A trip that was never attached has no group
    await expect(groups.getGroupForTrip('solo-1', 'solo-owner')).rejects.toThrow(NotFoundException);
  });

  it('admin recompute updates group fingerprint', async () => {
    const group = await groups.attachToGroup('source-1', 'author-1');
    const before = group.fingerprint.hash;
    const recomputed = await groups.recomputeGroup(group.id);
    expect(recomputed.fingerprint.hash).toBe(before);
    expect(recomputed.updatedAt >= group.createdAt).toBe(true);
  });

  it('verification: booking + completion → VERIFIED', () => {
    const v1 = groups.addEvidence('source-1', 'BOOKING_CONFIRMATION', 'booking-abc');
    expect(v1.status).toBe('PARTIAL');
    const v2 = groups.addEvidence('source-1', 'TRIP_COMPLETION', 'completion-xyz');
    expect(v2.status).toBe('VERIFIED');
    expect(v2.evidence).toHaveLength(2);
    expect(v2.lastEvidenceAt).toBeTruthy();
    expect(groups.getVerification('source-1').status).toBe('VERIFIED');
  });

  it('verification: duplicate sourceRef is ignored and user cannot toggle status', () => {
    groups.addEvidence('source-1', 'BOOKING_CONFIRMATION', 'booking-abc');
    const again = groups.addEvidence('source-1', 'BOOKING_CONFIRMATION', 'booking-abc');
    expect(again.evidence).toHaveLength(1);
    // No API to set status directly — only evidence changes it
    expect(groups.getVerification('source-1').status).toBe('PARTIAL');
  });

  it('admin inspect + recompute verification', () => {
    groups.addEvidence('source-1', 'CHECK_IN', 'checkin-1');
    const inspected = groups.inspectVerification('source-1');
    expect(inspected.evidence).toHaveLength(1);
    expect(inspected.status).toBe('PARTIAL');
    const recomputed = groups.recomputeVerification('source-1');
    expect(recomputed.status).toBe('PARTIAL');
  });
});

describe('TripGroupService — Prisma persistence (trip_groups + trips)', () => {
  let trips: { get: jest.Mock; fingerprint: jest.Mock };
  let prisma: {
    tripGroup: { upsert: jest.Mock; findUnique: jest.Mock; findMany: jest.Mock; update: jest.Mock };
    trip: { update: jest.Mock; findMany: jest.Mock; findFirst: jest.Mock };
  };
  let groups: TripGroupService;

  /** Same canonical hash for source/derived, a distinct hash for unrelated trips. */
  const hashByTrip: Record<string, string> = {
    'source-1': 'hash-canonical-a',
    'derived-1': 'hash-canonical-a',
  };

  const groupRow = (over: Record<string, unknown> = {}) => ({
    id: 'group-1',
    fingerprint: 'hash-canonical-a',
    fingerprintVersion: 1,
    destinationKey: null,
    dayCount: null,
    canonicalPayload: null,
    memberCount: 1,
    originalTripId: 'source-1',
    createdAt: new Date('2026-09-20T00:00:00.000Z'),
    updatedAt: new Date('2026-09-20T00:00:00.000Z'),
    trips: [{ id: 'source-1' }],
    ...over,
  });

  beforeEach(() => {
    trips = {
      get: jest.fn().mockResolvedValue(makeTrip()),
      fingerprint: jest.fn().mockImplementation((tripId: string) =>
        Promise.resolve({ version: 1 as const, hash: hashByTrip[tripId] ?? 'hash-canonical-x' })
      ),
    };
    prisma = {
      tripGroup: {
        upsert: jest.fn().mockResolvedValue(groupRow({ memberCount: 0 })),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn().mockResolvedValue(groupRow()),
      },
      trip: {
        update: jest.fn().mockResolvedValue({}),
        findMany: jest.fn().mockResolvedValue([{ id: 'source-1' }, { id: 'derived-1' }]),
        findFirst: jest.fn(),
      },
    };
    groups = new TripGroupService(
      trips as unknown as TripService,
      prisma as unknown as PrismaService
    );
  });

  it('upserts one group per fingerprint and links the trip row', async () => {
    const group = await groups.attachToGroup('source-1', 'author-1');

    expect(prisma.tripGroup.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          fingerprint_fingerprintVersion: {
            fingerprint: 'hash-canonical-a',
            fingerprintVersion: 1,
          },
        },
        create: expect.objectContaining({ fingerprint: 'hash-canonical-a', fingerprintVersion: 1 }),
        update: {},
      })
    );
    expect(prisma.trip.update).toHaveBeenCalledWith({
      where: { id: 'source-1' },
      data: {
        tripGroupId: 'group-1',
        fingerprint: 'hash-canonical-a',
        fingerprintVersion: 1,
      },
    });
    expect(prisma.trip.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tripGroupId: 'group-1', deletedAt: null } })
    );
    expect(prisma.tripGroup.update).toHaveBeenCalledWith({
      where: { id: 'group-1' },
      data: { memberCount: 2 },
    });
    expect([...group.tripIds].sort()).toEqual(['derived-1', 'source-1']);
  });

  it('reads the group from trips.trip_group_id and throws for an ungrouped trip', async () => {
    prisma.trip.findFirst.mockResolvedValueOnce({ tripGroupId: 'group-1' });
    prisma.tripGroup.findUnique.mockResolvedValueOnce(groupRow());
    const group = await groups.getGroupForTrip('source-1', 'author-1');
    expect(prisma.tripGroup.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'group-1' } })
    );
    expect(group.tripIds.has('source-1')).toBe(true);

    prisma.trip.findFirst.mockResolvedValueOnce({ tripGroupId: null });
    await expect(groups.getGroupForTrip('solo-1', 'solo-owner')).rejects.toThrow(NotFoundException);
  });

  it('lists persisted groups with their member trips', async () => {
    prisma.tripGroup.findMany.mockResolvedValueOnce([groupRow()]);
    const all = await groups.listGroups();
    expect(all).toHaveLength(1);
    expect([...all[0].tripIds]).toEqual(['source-1']);
    expect(all[0].fingerprint).toEqual({ version: 1, hash: 'hash-canonical-a' });
  });

  it('recomputes the group fingerprint from its first member', async () => {
    prisma.tripGroup.findUnique.mockResolvedValueOnce(groupRow());
    prisma.tripGroup.update.mockResolvedValueOnce(groupRow());

    const group = await groups.recomputeGroup('group-1');

    expect(trips.get).toHaveBeenCalledWith('source-1', '');
    expect(trips.fingerprint).toHaveBeenCalledWith('source-1', 'author-1');
    expect(prisma.tripGroup.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'group-1' },
        data: { fingerprint: 'hash-canonical-a', fingerprintVersion: 1 },
      })
    );
    expect(group.fingerprint.hash).toBe('hash-canonical-a');
  });

  it('rejects recompute for a missing or empty group', async () => {
    prisma.tripGroup.findUnique.mockResolvedValueOnce(null);
    await expect(groups.recomputeGroup('missing')).rejects.toThrow(NotFoundException);

    prisma.tripGroup.findUnique.mockResolvedValueOnce(groupRow({ trips: [] }));
    await expect(groups.recomputeGroup('group-1')).rejects.toThrow(BadRequestException);
  });
});
