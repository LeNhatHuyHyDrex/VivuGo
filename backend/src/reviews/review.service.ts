import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import { InteractionService } from '../interactions/interaction.service';
import { distributionOf } from './site-feedback.service';
import {
  CreateReviewInput,
  CreateTargetReviewInput,
  MyReviewView,
  ReviewTargetRef,
  ReviewTargetType,
  ModeratedReviewView,
  ReviewEligibility,
  ReviewListResult,
  ReviewModerationAction,
  ReviewStatus,
  ReviewSummary,
  ReviewView,
  UpdateReviewInput,
} from './review.types';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_TITLE_LENGTH = 120;
const MAX_BODY_LENGTH = 4000;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

/** Author projection shared by every review read. */
const REVIEW_INCLUDE = {
  user: { select: { id: true, displayName: true, avatarUrl: true } },
} satisfies Prisma.ReviewInclude;

/** Admin reads also resolve the accommodation name for the moderation queue. */
const MODERATION_INCLUDE = {
  user: { select: { id: true, displayName: true, avatarUrl: true } },
  accommodation: { select: { name: true } },
} satisfies Prisma.ReviewInclude;

type ReviewRow = Prisma.ReviewGetPayload<{ include: typeof REVIEW_INCLUDE }>;
type ModerationRow = Prisma.ReviewGetPayload<{ include: typeof MODERATION_INCLUDE }>;

/** Target state per moderation action; `REMOVE` soft-deletes per ERD §1 conventions. */
const MODERATION_TARGET: Record<
  ReviewModerationAction,
  { status: ReviewStatus; deleted: boolean }
> = {
  PUBLISH: { status: 'PUBLISHED', deleted: false },
  HIDE: { status: 'HIDDEN', deleted: false },
  REMOVE: { status: 'REMOVED', deleted: true },
};

@Injectable()
export class ReviewService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly interactions?: InteractionService,
  ) {}

  /**
   * Public accommodation review list. Only `PUBLISHED`, non-deleted reviews are exposed, so a
   * pending or hidden review never leaks through the catalog surface.
   */
  async listForAccommodation(idOrSlug: string, limit?: number): Promise<ReviewListResult> {
    const accommodation = await this.resolveAccommodation(idOrSlug);
    const take = this.normalizeLimit(limit);
    const where: Prisma.ReviewWhereInput = {
      accommodationId: accommodation.id,
      status: 'PUBLISHED',
      deletedAt: null,
    };
    const [rows, aggregate] = await Promise.all([
      this.prisma.review.findMany({
        where,
        include: REVIEW_INCLUDE,
        orderBy: { createdAt: 'desc' },
        take,
      }),
      this.prisma.review.aggregate({
        where,
        _avg: { rating: true },
        _count: { _all: true },
      }),
    ]);
    return {
      data: rows.map((row) => this.toView(row)),
      summary: {
        avg: this.round(aggregate._avg.rating ?? 0),
        count: aggregate._count._all ?? 0,
      },
      meta: { limit: take, generatedAt: new Date().toISOString() },
    };
  }

  /** Latest published stay reviews across the catalog (community "Đánh giá chỗ ở" tab). */
  async listRecent(limit?: number): Promise<{ data: Array<ReviewView & { accommodationName: string | null; accommodationSlug: string | null }>; summary: ReviewSummary & { distribution: Record<1 | 2 | 3 | 4 | 5, number> } }> {
    const where: Prisma.ReviewWhereInput = { status: 'PUBLISHED', deletedAt: null };
    const [rows, aggregate, groups] = await Promise.all([
      this.prisma.review.findMany({
        where,
        include: { ...REVIEW_INCLUDE, accommodation: { select: { name: true, slug: true } } },
        orderBy: { createdAt: 'desc' },
        take: this.normalizeLimit(limit),
      }),
      this.prisma.review.aggregate({ where, _avg: { rating: true }, _count: { _all: true } }),
      this.prisma.review.groupBy({ by: ['rating'], where, _count: { _all: true } }),
    ]);
    return {
      data: rows.map((row) => ({
        ...this.toView(row),
        accommodationName: row.accommodation?.name ?? null,
        accommodationSlug: row.accommodation?.slug ?? null,
      })),
      summary: {
        avg: this.round(aggregate._avg.rating ?? 0),
        count: aggregate._count._all ?? 0,
        distribution: distributionOf(groups),
      },
    };
  }

  /**
   * Completed stays the caller may review.
   *
   * Per RBAC §2.3 a review is only allowed when a `COMPLETED` booking exists for the exact
   * accommodation, and a partner can never review their own property — both rules are evaluated
   * here so the UI can explain why a stay is not reviewable.
   */
  async eligibility(userId: string): Promise<ReviewEligibility[]> {
    const bookings = await this.prisma.booking.findMany({
      where: { userId, status: 'COMPLETED' },
      select: {
        id: true,
        bookingCode: true,
        accommodationId: true,
        checkOutDate: true,
        completedAt: true,
        accommodation: { select: { id: true, name: true, partnerId: true } },
      },
      orderBy: { completedAt: 'desc' },
    });
    if (bookings.length === 0) return [];

    const partner = await this.prisma.partnerProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    const reviews = await this.prisma.review.findMany({
      where: { userId, bookingId: { in: bookings.map((booking) => booking.id) } },
      include: REVIEW_INCLUDE,
    });
    const reviewByBooking = new Map(
      reviews
        .filter((review) => review.bookingId !== null)
        .map((review) => [review.bookingId as string, review])
    );

    return bookings.map((booking) => {
      const existing = reviewByBooking.get(booking.id) ?? null;
      const ownProperty = Boolean(partner && booking.accommodation?.partnerId === partner.id);
      const reason = existing ? 'ALREADY_REVIEWED' : ownProperty ? 'OWN_PROPERTY' : undefined;
      return {
        bookingId: booking.id,
        bookingCode: booking.bookingCode,
        accommodationId: booking.accommodation?.id ?? booking.accommodationId ?? null,
        accommodationName: booking.accommodation?.name ?? null,
        checkOutDate: this.dateOnly(booking.checkOutDate),
        completedAt: booking.completedAt?.toISOString() ?? null,
        canReview: !existing && !ownProperty,
        ...(reason ? { reason } : {}),
        existingReview: existing ? this.toView(existing) : null,
      };
    });
  }

  async create(userId: string, input: CreateReviewInput): Promise<ReviewView> {
    const rating = this.validateRating(input.rating);
    const title = this.cleanText(input.title, MAX_TITLE_LENGTH, 'title');
    const body = this.cleanText(input.body, MAX_BODY_LENGTH, 'body');

    const booking = await this.prisma.booking.findUnique({
      where: { id: input.bookingId },
      select: {
        id: true,
        userId: true,
        status: true,
        accommodationId: true,
        accommodation: { select: { id: true, partnerId: true } },
      },
    });
    // 404 rather than 403 so a caller cannot probe another user's booking ids (RBAC §3.5).
    if (!booking || booking.userId !== userId) throw new NotFoundException('Booking not found.');
    if (booking.status !== 'COMPLETED')
      throw new UnprocessableEntityException('Only completed stays can be reviewed.');
    if (!booking.accommodationId)
      throw new UnprocessableEntityException('This booking has no accommodation to review.');

    const partner = await this.prisma.partnerProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (partner && booking.accommodation?.partnerId === partner.id)
      throw new ForbiddenException('Partners cannot review their own property.');

    const existing = await this.prisma.review.findUnique({
      where: { userId_bookingId: { userId, bookingId: booking.id } },
      select: { id: true },
    });
    if (existing) throw new ConflictException('This stay has already been reviewed.');

    const created = await this.prisma.review.create({
      data: {
        id: randomUUID(),
        userId,
        bookingId: booking.id,
        accommodationId: booking.accommodationId,
        rating,
        title,
        body,
        // New reviews stay PENDING until an admin publishes them (moderation-safe default).
        status: 'PENDING',
        isVerifiedStay: true,
      },
      include: REVIEW_INCLUDE,
    });
    this.trackReview(userId, 'ACCOMMODATION', booking.accommodationId, rating);
    return this.toView(created);
  }

  private trackReview(userId: string, type: 'PLACE' | 'RESTAURANT' | 'ACCOMMODATION', id: string, rating: number): void {
    if (rating >= 4) this.interactions?.track(userId, type, id, 'review_positive', { rating });
    else if (rating <= 2) this.interactions?.track(userId, type, id, 'review_negative', { rating });
  }

  // ─── Target (booking-less) reviews ───

  /**
   * Public list for any reviewable target; `idOrSlug` is a uuid or catalog slug. Only
   * `PUBLISHED`, non-deleted reviews are returned.
   */
  async listForTarget(
    type: ReviewTargetType,
    idOrSlug: string,
    limit?: number
  ): Promise<ReviewListResult> {
    if (type === 'ACCOMMODATION') return this.listForAccommodation(idOrSlug, limit);
    const target = await this.resolveTarget(type, idOrSlug);
    const take = this.normalizeLimit(limit);
    const where: Prisma.ReviewWhereInput = {
      ...this.targetWhere(target),
      status: 'PUBLISHED',
      deletedAt: null,
    };
    const [rows, aggregate] = await Promise.all([
      this.prisma.review.findMany({
        where,
        include: REVIEW_INCLUDE,
        orderBy: { createdAt: 'desc' },
        take,
      }),
      this.prisma.review.aggregate({ where, _avg: { rating: true }, _count: { _all: true } }),
    ]);
    return {
      data: rows.map((row) => this.toView(row)),
      summary: {
        avg: this.round(aggregate._avg.rating ?? 0),
        count: aggregate._count._all ?? 0,
      },
      meta: { limit: take, generatedAt: new Date().toISOString() },
    };
  }

  /**
   * Signed-in travellers may review a place, restaurant or accommodation without a booking.
   * One review per user per target (duplicate -> 409). A review of an accommodation the user
   * holds a completed/paid booking for is flagged `isVerifiedStay`. Starts `PENDING` (moderation).
   */
  async createForTarget(userId: string, input: CreateTargetReviewInput): Promise<ReviewView> {
    const rating = this.validateRating(input.rating);
    const title = this.cleanText(input.title, MAX_TITLE_LENGTH, 'title');
    const body = this.cleanText(input.body, MAX_BODY_LENGTH, 'body');
    const target = await this.resolveTarget(input.targetType, input.targetId);

    if (target.partnerId) {
      const partner = await this.prisma.partnerProfile.findUnique({
        where: { userId },
        select: { id: true },
      });
      if (partner && partner.id === target.partnerId)
        throw new ForbiddenException('Partners cannot review their own property.');
    }

    const duplicate = await this.prisma.review.findFirst({
      where: { userId, deletedAt: null, ...this.targetWhere(target) },
      select: { id: true },
    });
    if (duplicate) throw new ConflictException('You have already reviewed this.');

    let bookingId: string | null = null;
    let verified = false;
    if (target.type === 'ACCOMMODATION') {
      const stays = await this.prisma.booking.findMany({
        where: {
          userId,
          accommodationId: target.id,
          status: { in: ['COMPLETED', 'PAID', 'CONFIRMED'] },
        },
        select: { id: true, status: true },
        orderBy: { createdAt: 'desc' },
      });
      verified = stays.length > 0;
      const completed = stays.filter((stay) => stay.status === 'COMPLETED');
      if (completed.length > 0) {
        const used = await this.prisma.review.findMany({
          where: { userId, bookingId: { in: completed.map((stay) => stay.id) } },
          select: { bookingId: true },
        });
        const usedIds = new Set(used.map((row) => row.bookingId));
        bookingId = completed.find((stay) => !usedIds.has(stay.id))?.id ?? null;
      }
    }

    try {
      const created = await this.prisma.review.create({
        data: {
          id: randomUUID(),
          userId,
          bookingId,
          accommodationId: target.type === 'ACCOMMODATION' ? target.id : null,
          placeId: target.type === 'PLACE' ? target.id : null,
          restaurantId: target.type === 'RESTAURANT' ? target.id : null,
          rating,
          title,
          body,
          status: 'PENDING',
          isVerifiedStay: verified,
        },
        include: REVIEW_INCLUDE,
      });
      this.trackReview(userId, target.type, target.id, rating);
      return this.toView(created);
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002')
        throw new ConflictException('You have already reviewed this.');
      throw error;
    }
  }

  /** The caller's own reviews (any status) with the target they are about. */
  async listMine(userId: string, limit?: number): Promise<MyReviewView[]> {
    const rows = await this.prisma.review.findMany({
      where: { userId, deletedAt: null },
      include: {
        ...REVIEW_INCLUDE,
        accommodation: { select: { id: true, name: true, slug: true } },
        place: { select: { id: true, name: true, slug: true } },
        restaurant: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit === undefined ? 100 : Math.min(this.normalizeLimit(limit), MAX_LIMIT),
    });
    return rows.map((row) => {
      const target: ReviewTargetRef | null = row.place
        ? { type: 'PLACE', ...row.place }
        : row.restaurant
          ? { type: 'RESTAURANT', ...row.restaurant }
          : row.accommodation
            ? { type: 'ACCOMMODATION', ...row.accommodation }
            : null;
      return { ...this.toView(row), target };
    });
  }

  private targetWhere(target: {
    type: ReviewTargetType;
    id: string;
  }): Pick<Prisma.ReviewWhereInput, 'accommodationId' | 'placeId' | 'restaurantId'> {
    if (target.type === 'PLACE') return { placeId: target.id };
    if (target.type === 'RESTAURANT') return { restaurantId: target.id };
    return { accommodationId: target.id };
  }

  /** Resolves a catalog target by uuid or slug; unknown or soft-deleted targets are 404. */
  private async resolveTarget(
    type: ReviewTargetType,
    idOrSlug: string
  ): Promise<{ type: ReviewTargetType; id: string; name: string; partnerId: string | null }> {
    if (!['PLACE', 'RESTAURANT', 'ACCOMMODATION'].includes(type))
      throw new BadRequestException('target_type must be PLACE, RESTAURANT or ACCOMMODATION.');
    if (typeof idOrSlug !== 'string' || !idOrSlug.trim())
      throw new BadRequestException('target_id is required.');
    const key = idOrSlug.trim();
    const where = UUID_PATTERN.test(key)
      ? { id: key, deletedAt: null }
      : { slug: key, deletedAt: null };
    const select = { id: true, name: true, partnerId: true } as const;
    const row =
      type === 'PLACE'
        ? await this.prisma.place.findFirst({ where, select: { id: true, name: true } })
        : type === 'RESTAURANT'
          ? await this.prisma.restaurant.findFirst({ where, select })
          : await this.prisma.accommodation.findFirst({ where, select });
    if (!row) throw new NotFoundException('Review target not found.');
    return {
      type,
      id: row.id,
      name: row.name,
      partnerId: 'partnerId' in row ? ((row.partnerId as string | null) ?? null) : null,
    };
  }

  /** Owner edit. Editing live content sends it back to the moderation queue. */
  async updateOwn(userId: string, reviewId: string, patch: UpdateReviewInput): Promise<ReviewView> {
    const review = await this.prisma.review.findUnique({
      where: { id: reviewId },
      include: REVIEW_INCLUDE,
    });
    if (!review || review.userId !== userId) throw new NotFoundException('Review not found.');
    if (review.deletedAt || review.status === 'REMOVED')
      throw new ConflictException('Removed reviews cannot be edited.');

    const rating = patch.rating === undefined ? review.rating : this.validateRating(patch.rating);
    const title =
      patch.title === undefined
        ? review.title
        : this.cleanText(patch.title, MAX_TITLE_LENGTH, 'title');
    const body =
      patch.body === undefined ? review.body : this.cleanText(patch.body, MAX_BODY_LENGTH, 'body');

    const contentChanged =
      rating !== review.rating || title !== review.title || body !== review.body;
    const requiresRemoderation = contentChanged && review.status === 'PUBLISHED';

    const updated = await this.prisma.review.update({
      where: { id: review.id },
      data: {
        rating,
        title,
        body,
        ...(requiresRemoderation
          ? { status: 'PENDING', moderatedBy: null, moderatedAt: null, moderationNote: null }
          : {}),
      },
      include: REVIEW_INCLUDE,
    });
    return this.toView(updated);
  }

  /** Admin moderation queue. */
  async listForModeration(status?: ReviewStatus, limit?: number): Promise<ModeratedReviewView[]> {
    const rows = await this.prisma.review.findMany({
      where: { deletedAt: null, ...(status ? { status } : {}) },
      include: MODERATION_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: this.normalizeLimit(limit),
    });
    return rows.map((row) => this.toModeratedView(row));
  }

  /**
   * Admin decision. Hide/remove require a reason so every public removal is auditable; the
   * rating aggregate is recalculated by the `reviews_sync_accommodation_rating` DB trigger.
   */
  async moderate(
    reviewId: string,
    moderatorId: string,
    action: ReviewModerationAction,
    note?: string
  ): Promise<ModeratedReviewView> {
    const target = MODERATION_TARGET[action];
    if (!target) throw new BadRequestException('Unsupported moderation action.');

    const review = await this.prisma.review.findUnique({
      where: { id: reviewId },
      select: { id: true },
    });
    if (!review) throw new NotFoundException('Review not found.');

    const trimmedNote = note?.trim() || null;
    if ((action === 'HIDE' || action === 'REMOVE') && !trimmedNote)
      throw new BadRequestException('A moderation note is required when hiding or removing a review.');

    const updated = await this.prisma.review.update({
      where: { id: review.id },
      data: {
        status: target.status,
        deletedAt: target.deleted ? new Date() : null,
        moderatedBy: moderatorId,
        moderatedAt: new Date(),
        moderationNote: trimmedNote,
      },
      include: MODERATION_INCLUDE,
    });
    return this.toModeratedView(updated);
  }

  // ─── Persistence helpers ───

  /** Accepts an accommodation id (uuid) or slug so both API shapes resolve the same row. */
  private async resolveAccommodation(idOrSlug: string): Promise<{ id: string; name: string }> {
    const accommodation = await this.prisma.accommodation.findFirst({
      where: UUID_PATTERN.test(idOrSlug)
        ? { id: idOrSlug, deletedAt: null }
        : { slug: idOrSlug, deletedAt: null },
      select: { id: true, name: true },
    });
    if (!accommodation) throw new NotFoundException('Accommodation not found.');
    return accommodation;
  }

  private normalizeLimit(limit?: number): number {
    if (limit === undefined) return DEFAULT_LIMIT;
    if (!Number.isInteger(limit) || limit < 1) return DEFAULT_LIMIT;
    return Math.min(limit, MAX_LIMIT);
  }

  private validateRating(value: number): number {
    if (!Number.isInteger(value) || value < 1 || value > 5)
      throw new BadRequestException('Rating must be an integer from 1 to 5.');
    return value;
  }

  /** Trims optional free text; empty input clears the field, over-long input is rejected. */
  private cleanText(value: string | null | undefined, max: number, field: string): string | null {
    if (value === null || value === undefined) return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (trimmed.length > max)
      throw new BadRequestException(`${field} must be at most ${max} characters.`);
    return trimmed;
  }

  private round(value: number): number {
    return Math.round(value * 10) / 10;
  }

  private dateOnly(value: Date): string {
    return value.toISOString().slice(0, 10);
  }

  // ─── Mapping helpers ───

  private toView(row: ReviewRow): ReviewView {
    return {
      id: row.id,
      rating: row.rating,
      title: row.title,
      body: row.body,
      status: row.status as ReviewStatus,
      isVerifiedStay: row.isVerifiedStay,
      accommodationId: row.accommodationId,
      placeId: row.placeId,
      restaurantId: row.restaurantId,
      bookingId: row.bookingId,
      author: {
        id: row.user.id,
        displayName: row.user.displayName,
        avatarUrl: row.user.avatarUrl,
      },
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private toModeratedView(row: ModerationRow): ModeratedReviewView {
    return {
      ...this.toView(row),
      accommodationName: row.accommodation?.name ?? null,
      moderationNote: row.moderationNote,
      moderatedBy: row.moderatedBy,
      moderatedAt: row.moderatedAt?.toISOString() ?? null,
    };
  }
}
