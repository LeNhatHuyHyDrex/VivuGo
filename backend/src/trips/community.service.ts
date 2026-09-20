import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { TripService } from './trip.service';
import { Trip } from './trip.types';
import { CommunityComment, CommunityEntry, CommunityReport } from './community.types';

@Injectable()
export class CommunityService {
  private readonly likes = new Map<string, Set<string>>();
  private readonly follows = new Map<string, Set<string>>();
  private readonly comments = new Map<string, CommunityComment[]>();
  private readonly reports = new Map<string, CommunityReport>();
  private readonly ratings = new Map<string, Map<string, number>>();

  constructor(private readonly trips: TripService) {}

  feed(viewerId: string): CommunityEntry[] {
    return this.trips.listPublic().map((trip) => this.toEntry(trip, viewerId));
  }

  detail(tripId: string, viewerId: string): CommunityEntry {
    const trip = this.trips.get(tripId, viewerId);
    if (trip.visibility === 'PRIVATE') throw new ForbiddenException('This trip is private.');
    return this.toEntry(trip, viewerId);
  }

  like(tripId: string, userId: string): CommunityEntry {
    this.trips.get(tripId, userId);
    if (!this.likes.has(tripId)) this.likes.set(tripId, new Set());
    const set = this.likes.get(tripId)!;
    set.has(userId) ? set.delete(userId) : set.add(userId);
    return this.detail(tripId, userId);
  }

  follow(tripId: string, userId: string): CommunityEntry {
    this.trips.get(tripId, userId);
    if (!this.follows.has(tripId)) this.follows.set(tripId, new Set());
    const set = this.follows.get(tripId)!;
    set.has(userId) ? set.delete(userId) : set.add(userId);
    return this.detail(tripId, userId);
  }

  rate(tripId: string, userId: string, score: number): CommunityEntry {
    this.trips.get(tripId, userId);
    if (!Number.isInteger(score) || score < 1 || score > 5) throw new BadRequestException('Rating must be an integer from 1 to 5.');
    if (!this.ratings.has(tripId)) this.ratings.set(tripId, new Map());
    this.ratings.get(tripId)!.set(userId, score);
    return this.detail(tripId, userId);
  }

  addComment(tripId: string, authorId: string, body: string): CommunityComment {
    this.trips.get(tripId, authorId);
    if (!body.trim() || body.trim().length > 2000) throw new BadRequestException('Comment must be between 1 and 2000 characters.');
    if (!this.comments.has(tripId)) this.comments.set(tripId, []);
    const comment: CommunityComment = { id: randomUUID(), tripId, authorId, body: body.trim(), createdAt: new Date().toISOString(), hidden: false };
    this.comments.get(tripId)!.push(comment);
    return comment;
  }

  listComments(tripId: string, viewerId: string): CommunityComment[] {
    this.trips.get(tripId, viewerId);
    return (this.comments.get(tripId) ?? []).filter((c) => !c.hidden);
  }

  report(reporterId: string, target: 'TRIP' | 'COMMENT' | 'REVIEW' | 'USER', targetId: string, reason: string): CommunityReport {
    if (!reason.trim() || reason.trim().length < 10) throw new BadRequestException('Report reason must be at least 10 characters.');
    const report: CommunityReport = { id: randomUUID(), reporterId, target, targetId, reason: reason.trim(), status: 'OPEN', createdAt: new Date().toISOString() };
    this.reports.set(report.id, report);
    return report;
  }

  private toEntry(trip: Trip, viewerId: string): CommunityEntry {
    const tripId = trip.id;
    const likeSet = this.likes.get(tripId) ?? new Set<string>();
    const followSet = this.follows.get(tripId) ?? new Set<string>();
    const ratingMap = this.ratings.get(tripId) ?? new Map<string, number>();
    const ratingValues = [...ratingMap.values()];
    return {
      trip,
      likeCount: likeSet.size,
      commentCount: (this.comments.get(tripId) ?? []).filter((c) => !c.hidden).length,
      followerCount: followSet.size,
      viewerLiked: likeSet.has(viewerId),
      viewerFollowing: followSet.has(viewerId),
      averageRating: ratingValues.length > 0 ? Math.round((ratingValues.reduce((a, b) => a + b, 0) / ratingValues.length) * 10) / 10 : undefined,
    };
  }
}
