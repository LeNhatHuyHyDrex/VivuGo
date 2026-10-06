import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import { TripService } from './trip.service';
import { Trip } from './trip.types';
import { CommunityComment, CommunityEntry, CommunityReport } from './community.types';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class CommunityService {
  /**
   * Per-user trip ratings are kept in memory: the schema has no trip-rating entity
   * (`reviews` is accommodation-scoped and `trips` only stores aggregates), so this is
   * the one community action that is not yet persisted. Likes, follows, comments and
   * reports all go through Prisma.
   */
  private readonly ratings = new Map<string, Map<string, number>>();

  constructor(
    private readonly trips: TripService,
    private readonly prisma: PrismaService
  ) {}

  async feed(viewerId: string): Promise<CommunityEntry[]> {
    const trips = await this.trips.listPublic();
    return Promise.all(trips.map((trip) => this.toEntry(trip, viewerId)));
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

  async rate(tripId: string, userId: string, score: number): Promise<CommunityEntry> {
    await this.trips.get(tripId, userId);
    if (!Number.isInteger(score) || score < 1 || score > 5) throw new BadRequestException('Rating must be an integer from 1 to 5.');
    if (!this.ratings.has(tripId)) this.ratings.set(tripId, new Map());
    this.ratings.get(tripId)!.set(userId, score);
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
    });
    return comments.map((comment) => this.toComment(comment));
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
    const [likeCount, commentCount, followerCount, viewerLiked, viewerFollowing] = await Promise.all([
      this.prisma.tripLike.count({ where: { tripId } }),
      this.prisma.comment.count({ where: { tripId, status: 'PUBLISHED', deletedAt: null } }),
      this.prisma.follow.count({ where: { followeeId: trip.ownerId } }),
      this.hasLiked(tripId, viewerId),
      this.isFollowing(trip.ownerId, viewerId),
    ]);
    const ratingMap = this.ratings.get(tripId) ?? new Map<string, number>();
    const ratingValues = [...ratingMap.values()];
    return {
      trip,
      likeCount,
      commentCount,
      followerCount,
      viewerLiked,
      viewerFollowing,
      averageRating: ratingValues.length > 0 ? Math.round((ratingValues.reduce((a, b) => a + b, 0) / ratingValues.length) * 10) / 10 : undefined,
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

  private toComment(row: { id: string; tripId: string | null; userId: string; body: string; status: string; createdAt: Date }): CommunityComment {
    return {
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
