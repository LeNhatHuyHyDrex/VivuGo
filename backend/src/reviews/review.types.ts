/** Review lifecycle — mirrors the Prisma `ReviewStatus` enum (ERD §2). */
export type ReviewStatus = 'PENDING' | 'PUBLISHED' | 'HIDDEN' | 'REMOVED';

/** Admin moderation actions exposed by `POST /v1/admin/reviews/:id/moderate`. */
export type ReviewModerationAction = 'PUBLISH' | 'HIDE' | 'REMOVE';

/** Why a completed stay cannot be reviewed. */
export type ReviewIneligibleReason = 'ALREADY_REVIEWED' | 'OWN_PROPERTY';

/** Public/owner representation of a review. */
export interface ReviewView {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  status: ReviewStatus;
  isVerifiedStay: boolean;
  accommodationId: string | null;
  placeId: string | null;
  restaurantId: string | null;
  bookingId: string | null;
  author: ReviewAuthor;
  createdAt: string;
  updatedAt: string;
}

/** Admin representation adds the moderation trail. */
export interface ModeratedReviewView extends ReviewView {
  accommodationName: string | null;
  moderationNote: string | null;
  moderatedBy: string | null;
  moderatedAt: string | null;
}

export interface ReviewAuthor {
  id: string;
  displayName: string | null;
  avatarUrl: string | null;
}

/** One completed booking the caller may (or may not) review. */
export interface ReviewEligibility {
  bookingId: string;
  bookingCode: string;
  accommodationId: string | null;
  accommodationName: string | null;
  checkOutDate: string;
  completedAt: string | null;
  canReview: boolean;
  reason?: ReviewIneligibleReason;
  /** Present when the caller already reviewed this stay, so the UI can offer an edit. */
  existingReview: ReviewView | null;
}

export interface ReviewSummary {
  avg: number;
  count: number;
}

export interface ReviewListResult {
  data: ReviewView[];
  summary: ReviewSummary;
  meta: { limit: number; generatedAt: string };
}

export interface CreateReviewInput {
  bookingId: string;
  rating: number;
  title?: string;
  body?: string;
}

export interface UpdateReviewInput {
  rating?: number;
  title?: string;
  body?: string;
}

/** Reviewable catalog target kinds (matches `CatalogEntityType`). */
export type ReviewTargetType = 'PLACE' | 'RESTAURANT' | 'ACCOMMODATION';

export interface ReviewTargetRef {
  type: ReviewTargetType;
  id: string;
  name: string;
  slug: string;
}

/** A review without a booking: `targetId` is a uuid or a catalog slug. */
export interface CreateTargetReviewInput {
  targetType: ReviewTargetType;
  targetId: string;
  rating: number;
  title?: string;
  body?: string;
}

/** `GET /v1/reviews/me` row: the review plus the thing it is about. */
export interface MyReviewView extends ReviewView {
  target: ReviewTargetRef | null;
}
