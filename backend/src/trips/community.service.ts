import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import { TripService } from './trip.service';
import { Trip } from './trip.types';
import { CommunityComment, CommunityEntry, CommunityReport } from './community.types';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class CommunityService {
  constructor(
    private readonly trips: TripService,
    private readonly prisma: PrismaService
  ) {}

  /** Feed entries are built with a fixed number of batched queries, independent of feed size. */
  async feed(viewerId: string): Promise<CommunityEntry[]> {
    const trips = await this.trips.listPublic();
    if (trips.length === 0) return [];
    const tripIds = trips.map((trip) => trip.id);
    const ownerIds = [...new Set(trips.map((trip) => trip.ownerId))];
    const viewer = UUID_PATTERN.test(viewerId) ? viewerId : null;
    const [likes, comments, followers, owners, ratings, viewerLikes, viewerFollows, viewerRatings] = await Promise.all([
      this.prisma.tripLike.groupBy({ by: ['tripId'], where: { tripId: { in: tripIds } }, _count: { _all: true } }),
      this.prisma.comment.groupBy({ by: ['tripId'], where: { tripId: { in: tripIds }, status: 'PUBLISHED', deletedAt: null }, _count: { _all: true } }),
      this.prisma.follow.groupBy({ by: ['followeeId'], where: { followeeId: { in: ownerIds } }, _count: { _all: true } }),
      this.prisma.user.findMany({ where: { id: { in: ownerIds } }, select: { id: true, displayName: true, avatarUrl: true } }),
      this.prisma.tripRating.groupBy({ by: ['tripId'], where: { tripId: { in: tripIds } }, _avg: { score: true }, _count: { _all: true } }),
      viewer ? this.prisma.tripLike.findMany({ where: { userId: viewer, tripId: { in: tripIds } }, select: { tripId: true } }) : Promise.resolve([]),
      viewer ? this.prisma.follow.findMany({ where: { followerId: viewer, followeeId: { in: ownerIds } }, select: { followeeId: true } }) : Promise.resolve([]),
      viewer ? this.prisma.tripRating.findMany({ where: { userId: viewer, tripId: { in: tripIds } }, select: { tripId: true, score: true } }) : Promise.resolve([]),
    ]);
    const likeBy = new Map(likes.map((row) => [row.tripId, row._count._all]));
    const commentBy = new Map(comments.map((row) => [row.tripId, row._count._all]));
    const followerBy = new Map(followers.map((row) => [row.followeeId, row._count._all]));
    const ownerBy = new Map(owners.map((row) => [row.id, row]));
    const ratingBy = new Map(ratings.map((row) => [row.tripId, row]));
    const liked = new Set(viewerLikes.map((row) => row.tripId));
    const following = new Set(viewerFollows.map((row) => row.followeeId));
    const myRating = new Map(viewerRatings.map((row) => [row.tripId, row.score]));
    return trips.map((trip) => {
      const rating = ratingBy.get(trip.id);
      const owner = ownerBy.get(trip.ownerId);
      return {
        trip,
        likeCount: likeBy.get(trip.id) ?? 0,
        commentCount: commentBy.get(trip.id) ?? 0,
        followerCount: followerBy.get(trip.ownerId) ?? 0,
        viewerLiked: liked.has(trip.id),
        viewerFollowing: viewer !== trip.ownerId && following.has(trip.ownerId),
        averageRating: rating?._avg.score == null ? undefined : Math.round(rating._avg.score * 10) / 10,
        ratingCount: rating?._count._all ?? 0,
        viewerRating: myRating.get(trip.id),
        authorName: owner?.displayName ?? undefined,
        authorAvatar: owner?.avatarUrl ?? undefined,
      };
    });
  }

  async detail(tripId: string, viewerId: string): Promise<CommunityEntry> {
    const trip = await this.trips.get(tripId, viewerId);
    if (trip.visibility === 'PRIVATE') throw new ForbiddenException('This trip is private.');
    return this.toEntry(trip, viewerId);
  }

  async like(tripId: string, userId: string): Promise<CommunityEntry> {
    await this.trips.get(tripId, userId);
    const key = { tripId, userId };
    const existing = await this.prisma.tripLike.findUnique({ where: { tripId_userId: key } });
    if (existing) await this.prisma.tripLike.delete({ where: { tripId_userId: key } });
    else await this.prisma.tripLike.create({ data: key });
    return this.detail(tripId, userId);
  }

  async follow(tripId: string, userId: string): Promise<CommunityEntry> {
    const trip = await this.trips.get(tripId, userId);
    // `follows` links users, so following a trip means following its author.
    if (userId === trip.ownerId) return this.toEntry(trip, userId);
    const key = { followerId: userId, followeeId: trip.ownerId };
    const existing = await this.prisma.follow.findUnique({ where: { followerId_followeeId: key } });
    if (existing) await this.prisma.follow.delete({ where: { followerId_followeeId: key } });
    else await this.prisma.follow.create({ data: key });
    return this.toEntry(trip, userId);
  }

  /** The caller's own stars on community trips, for "Đánh giá của tôi". */
  async myRatings(userId: string) {
    const rows = await this.prisma.tripRating.findMany({
      where: { userId },
      include: { trip: { select: { title: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
    return rows.map((r) => ({ tripId: r.tripId, title: r.trip.title, score: r.score, createdAt: r.createdAt.toISOString() }));
  }

  async rate(tripId: string, userId: string, score: number): Promise<CommunityEntry> {
    await this.trips.get(tripId, userId);
    if (!Number.isInteger(score) || score < 1 || score > 5) throw new BadRequestException('Rating must be an integer from 1 to 5.');
    const trip = await this.trips.get(tripId, userId);
    if (trip.ownerId === userId) throw new ForbiddenException('You cannot rate your own trip.');
    await this.prisma.tripRating.upsert({
      where: { tripId_userId: { tripId, userId } },
      create: { tripId, userId, score },
      update: { score },
    });
    const aggregate = await this.prisma.tripRating.aggregate({ where: { tripId }, _avg: { score: true }, _count: { _all: true } });
    await this.prisma.trip.update({
      where: { id: tripId },
      data: {
        ratingAvg: aggregate._avg.score === null ? null : Math.round(aggregate._avg.score * 10) / 10,
        ratingCount: aggregate._count._all,
      },
    });
    return this.detail(tripId, userId);
  }

  async addComment(tripId: string, authorId: string, body: string): Promise<CommunityComment> {
    await this.trips.get(tripId, authorId);
    if (!body.trim() || body.trim().length > 2000) throw new BadRequestException('Comment must be between 1 and 2000 characters.');
    const comment = await this.prisma.comment.create({
      data: { id: randomUUID(), tripId, userId: authorId, body: body.trim(), status: 'PUBLISHED' },
    });
    return this.toComment(comment);
  }

  async listComments(tripId: string, viewerId: string): Promise<CommunityComment[]> {
    await this.trips.get(tripId, viewerId);
    const comments = await this.prisma.comment.findMany({
      where: { tripId, status: 'PUBLISHED', deletedAt: null },
      orderBy: { createdAt: 'asc' },
      include: { user: { select: { displayName: true, avatarUrl: true } } },
    });
    return comments.map((comment) => this.toComment(comment, comment.user));
  }

  async report(reporterId: string, target: 'TRIP' | 'COMMENT' | 'REVIEW' | 'USER', targetId: string, reason: string): Promise<CommunityReport> {
    if (!reason.trim() || reason.trim().length < 10) throw new BadRequestException('Report reason must be at least 10 characters.');
    const report = await this.prisma.moderationReport.create({
      data: { id: randomUUID(), reporterId, targetType: target, targetId, reason: reason.trim() },
    });
    return this.toReport(report);
  }

  // ─── Persistence helpers ───

  private async toEntry(trip: Trip, viewerId: string): Promise<CommunityEntry> {
    const tripId = trip.id;
    const [likeCount, commentCount, followerCount, viewerLiked, viewerFollowing, owner, ratingAgg, viewerRating] = await Promise.all([
      this.prisma.tripLike.count({ where: { tripId } }),
      this.prisma.comment.count({ where: { tripId, status: 'PUBLISHED', deletedAt: null } }),
      this.prisma.follow.count({ where: { followeeId: trip.ownerId } }),
      this.hasLiked(tripId, viewerId),
      this.isFollowing(trip.ownerId, viewerId),
      this.prisma.user.findUnique({ where: { id: trip.ownerId }, select: { displayName: true, avatarUrl: true } }),
      this.prisma.tripRating.aggregate({ where: { tripId }, _avg: { score: true }, _count: { _all: true } }),
      UUID_PATTERN.test(viewerId)
        ? this.prisma.tripRating.findUnique({ where: { tripId_userId: { tripId, userId: viewerId } }, select: { score: true } })
        : Promise.resolve(null),
    ]);
    return {
      trip,
      likeCount,
      commentCount,
      followerCount,
      viewerLiked,
      viewerFollowing,
      averageRating: ratingAgg._avg.score === null ? undefined : Math.round(ratingAgg._avg.score * 10) / 10,
      ratingCount: ratingAgg._count._all,
      viewerRating: viewerRating?.score,
      authorName: owner?.displayName ?? undefined,
      authorAvatar: owner?.avatarUrl ?? undefined,
    };
  }

  /** Viewer ids such as `guest` are not uuids, so skip the persisted lookup for them. */
  private async hasLiked(tripId: string, viewerId: string): Promise<boolean> {
    if (!UUID_PATTERN.test(viewerId)) return false;
    const like = await this.prisma.tripLike.findUnique({ where: { tripId_userId: { tripId, userId: viewerId } } });
    return like !== null;
  }

  private async isFollowing(ownerId: string, viewerId: string): Promise<boolean> {
    if (!UUID_PATTERN.test(viewerId) || viewerId === ownerId) return false;
    const follow = await this.prisma.follow.findUnique({ where: { followerId_followeeId: { followerId: viewerId, followeeId: ownerId } } });
    return follow !== null;
  }

  private toComment(
    row: { id: string; tripId: string | null; userId: string; body: string; status: string; createdAt: Date },
    author?: { displayName: string | null; avatarUrl: string | null } | null
  ): CommunityComment {
    return {
      authorName: author?.displayName ?? undefined,
      authorAvatar: author?.avatarUrl ?? undefined,
      id: row.id,
      tripId: row.tripId ?? '',
      authorId: row.userId,
      body: row.body,
      createdAt: row.createdAt.toISOString(),
      hidden: row.status !== 'PUBLISHED',
    };
  }

  private toReport(row: { id: string; reporterId: string; targetType: string; targetId: string; reason: string; status: string; createdAt: Date }): CommunityReport {
    return {
      id: row.id,
      reporterId: row.reporterId,
      target: row.targetType as CommunityReport['target'],
      targetId: row.targetId,
      reason: row.reason,
      status: row.status as CommunityReport['status'],
      createdAt: row.createdAt.toISOString(),
    };
  }
}
