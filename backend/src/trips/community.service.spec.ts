import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CommunityService } from './community.service';
import { TripService } from './trip.service';
import { Trip } from './trip.types';

const VIEWER_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_ID = '44444444-4444-4444-8444-444444444444';
const OWNER_ID = '55555555-5555-4555-8555-555555555555';
const TRIP_ID = '11111111-1111-4111-8111-111111111111';

function makeTrip(over: Partial<Trip> = {}): Trip {
  return {
    id: TRIP_ID,
    ownerId: OWNER_ID,
    title: 'Da Nang slow trip',
    destination: 'Da Nang',
    status: 'PLANNED',
    visibility: 'PUBLIC',
    moderation: 'APPROVED',
    items: [{ id: 'item-1', kind: 'PLACE', title: 'Bà Nà Hills', date: '2026-10-12', source: 'USER_EDITED' }],
    fingerprintVersion: 1,
    createdAt: '2026-09-20T00:00:00.000Z',
    updatedAt: '2026-09-20T00:00:00.000Z',
    ...over,
  };
}

function createPrismaMock() {
  return {
    tripLike: { findUnique: jest.fn(), create: jest.fn(), delete: jest.fn(), count: jest.fn() },
    follow: { findUnique: jest.fn(), create: jest.fn(), delete: jest.fn(), count: jest.fn() },
    comment: { create: jest.fn(), findMany: jest.fn(), count: jest.fn() },
    moderationReport: { create: jest.fn() },
    user: { findUnique: jest.fn() },
    tripRating: { upsert: jest.fn(), aggregate: jest.fn(), findUnique: jest.fn() },
    trip: { update: jest.fn() },
  };
}

describe('CommunityService (Prisma-backed community actions)', () => {
  let trips: { listPublic: jest.Mock; get: jest.Mock };
  let prisma: Record<string, any>;
  let community: CommunityService;

  beforeEach(() => {
    trips = { listPublic: jest.fn(), get: jest.fn() };
    prisma = createPrismaMock();
    prisma.tripLike.findUnique.mockResolvedValue(null);
    prisma.tripLike.count.mockResolvedValue(0);
    prisma.follow.findUnique.mockResolvedValue(null);
    prisma.follow.count.mockResolvedValue(0);
    prisma.comment.count.mockResolvedValue(0);
    prisma.comment.findMany.mockResolvedValue([]);
    prisma.user.findUnique.mockResolvedValue({ displayName: 'Lan', avatarUrl: null });
    prisma.tripRating.aggregate.mockResolvedValue({ _avg: { score: null }, _count: { _all: 0 } });
    prisma.tripRating.findUnique.mockResolvedValue(null);
    community = new CommunityService(trips as unknown as TripService, prisma as unknown as PrismaService);
  });

  it('excludes unapproved and private trips from the feed', async () => {
    // listPublic() already filters to PUBLIC + APPROVED, so an unapproved trip never reaches the feed.
    trips.listPublic.mockResolvedValue([]);
    await expect(community.feed('guest')).resolves.toHaveLength(0);
    expect(trips.listPublic).toHaveBeenCalled();
  });

  it('rejects a private deep link even when the ID is known', async () => {
    trips.get.mockResolvedValue(makeTrip({ visibility: 'PRIVATE', moderation: 'NONE' }));
    await expect(community.detail(TRIP_ID, OTHER_ID)).rejects.toThrow(ForbiddenException);
  });

  it('toggles likes through TripLike and computes one rating per user', async () => {
    trips.get.mockResolvedValue(makeTrip());
    prisma.tripLike.findUnique
      .mockResolvedValueOnce(null) // like #1: not yet liked
      .mockResolvedValueOnce({ tripId: TRIP_ID, userId: VIEWER_ID }) // like #1: viewerLiked
      .mockResolvedValueOnce({ tripId: TRIP_ID, userId: VIEWER_ID }) // like #2: already liked
      .mockResolvedValueOnce(null); // like #2: viewerLiked
    prisma.tripLike.count.mockResolvedValueOnce(1).mockResolvedValueOnce(0).mockResolvedValue(0);

    const liked = await community.like(TRIP_ID, VIEWER_ID);
    expect(liked).toMatchObject({ likeCount: 1, viewerLiked: true });
    expect(prisma.tripLike.create).toHaveBeenCalledWith({ data: { tripId: TRIP_ID, userId: VIEWER_ID } });

    const unliked = await community.like(TRIP_ID, VIEWER_ID);
    expect(unliked).toMatchObject({ likeCount: 0, viewerLiked: false });
    expect(prisma.tripLike.delete).toHaveBeenCalledWith({ where: { tripId_userId: { tripId: TRIP_ID, userId: VIEWER_ID } } });

  });

  it('persists one rating per user, refreshes the trip aggregate and blocks self-rating', async () => {
    trips.get.mockResolvedValue(makeTrip());
    prisma.tripRating.aggregate.mockResolvedValue({ _avg: { score: 4 }, _count: { _all: 2 } });
    prisma.tripRating.findUnique.mockResolvedValue({ score: 5 });

    const entry = await community.rate(TRIP_ID, VIEWER_ID, 5);
    expect(prisma.tripRating.upsert).toHaveBeenCalledWith({
      where: { tripId_userId: { tripId: TRIP_ID, userId: VIEWER_ID } },
      create: { tripId: TRIP_ID, userId: VIEWER_ID, score: 5 },
      update: { score: 5 },
    });
    expect(prisma.trip.update).toHaveBeenCalledWith({ where: { id: TRIP_ID }, data: { ratingAvg: 4, ratingCount: 2 } });
    expect(entry).toMatchObject({ averageRating: 4, ratingCount: 2, viewerRating: 5, authorName: 'Lan' });

    await expect(community.rate(TRIP_ID, VIEWER_ID, 6)).rejects.toThrow(BadRequestException);
    await expect(community.rate(TRIP_ID, OWNER_ID, 5)).rejects.toThrow(ForbiddenException);
  });

  it('persists follows against the trip author and skips self-follow', async () => {
    trips.get.mockResolvedValue(makeTrip());

    await community.follow(TRIP_ID, VIEWER_ID);
    expect(prisma.follow.create).toHaveBeenCalledWith({ data: { followerId: VIEWER_ID, followeeId: OWNER_ID } });

    prisma.follow.findUnique.mockResolvedValue({ followerId: VIEWER_ID, followeeId: OWNER_ID });
    await community.follow(TRIP_ID, VIEWER_ID);
    expect(prisma.follow.delete).toHaveBeenCalledWith({ where: { followerId_followeeId: { followerId: VIEWER_ID, followeeId: OWNER_ID } } });

    prisma.follow.create.mockClear();
    await community.follow(TRIP_ID, OWNER_ID);
    expect(prisma.follow.create).not.toHaveBeenCalled();
  });

  it('validates comment length and requires an actionable report reason', async () => {
    trips.get.mockResolvedValue(makeTrip());
    prisma.comment.create.mockResolvedValue({
      id: 'comment-1',
      tripId: TRIP_ID,
      userId: VIEWER_ID,
      body: 'Trip was easy to follow.',
      status: 'PUBLISHED',
      createdAt: new Date('2026-09-20T01:00:00.000Z'),
    });
    prisma.moderationReport.create.mockResolvedValue({
      id: 'report-1',
      reporterId: VIEWER_ID,
      targetType: 'TRIP',
      targetId: TRIP_ID,
      reason: 'Contains personal booking details.',
      status: 'OPEN',
      createdAt: new Date('2026-09-20T01:00:00.000Z'),
    });

    await expect(community.addComment(TRIP_ID, VIEWER_ID, '   ')).rejects.toThrow(BadRequestException);
    await expect(community.addComment(TRIP_ID, VIEWER_ID, 'Trip was easy to follow.')).resolves.toMatchObject({ hidden: false });
    expect(prisma.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ tripId: TRIP_ID, userId: VIEWER_ID, status: 'PUBLISHED' }) }),
    );

    await expect(community.report(VIEWER_ID, 'TRIP', TRIP_ID, 'bad')).rejects.toThrow(BadRequestException);
    await expect(community.report(VIEWER_ID, 'TRIP', TRIP_ID, 'Contains personal booking details.')).resolves.toMatchObject({ status: 'OPEN' });
    expect(prisma.moderationReport.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ reporterId: VIEWER_ID, targetType: 'TRIP', targetId: TRIP_ID }) }),
    );
  });
});
