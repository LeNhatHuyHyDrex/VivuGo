import instance from "../utils/AxiosCustomize";
import type { SavedTrip } from "./itineraryService";

/**
 * Community client: shared trips, stay reviews (completed bookings only) and website feedback.
 * Every number shown here comes from the backend; nothing is invented client-side.
 */

/** Account that owns the suggested itineraries; they belong to the samples page, not the community grid. */
export const SAMPLE_AUTHOR = "VivuGo gợi ý";

export interface CommunityEntry {
  trip: SavedTrip;
  likeCount: number;
  commentCount: number;
  followerCount: number;
  viewerLiked: boolean;
  viewerFollowing: boolean;
  averageRating?: number;
  ratingCount?: number;
  viewerRating?: number;
  authorName?: string;
  authorAvatar?: string;
}

export interface CommunityComment {
  id: string;
  tripId: string;
  authorId: string;
  authorName?: string;
  authorAvatar?: string;
  body: string;
  createdAt: string;
  hidden: boolean;
}

export interface FeedbackAuthor {
  id: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface SiteFeedback {
  id: string;
  rating: number;
  body: string;
  status: string;
  author: FeedbackAuthor;
  createdAt: string;
  updatedAt: string;
}

export interface RatingSummary {
  avg: number;
  count: number;
  /** Published entries per star, 1..5. */
  distribution?: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface SiteFeedbackList {
  data: SiteFeedback[];
  summary: RatingSummary;
}

export interface StayReview {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  isVerifiedStay: boolean;
  author: FeedbackAuthor;
  accommodationName: string | null;
  accommodationSlug: string | null;
  createdAt: string;
}

export interface ReviewEligibility {
  bookingId: string;
  bookingCode: string;
  accommodationName: string | null;
  checkOutDate: string;
  canReview: boolean;
  reason?: "ALREADY_REVIEWED" | "OWN_PROPERTY";
  existingReview: { id: string; rating: number; title: string | null; body: string | null; status: string } | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** In-flight/very recent feed requests are shared (hero counters + trips tab load together). */
const feedCache = new Map<string, { at: number; promise: Promise<CommunityEntry[]> }>();

export const fetchFeed = (viewerId?: string, { fresh = false } = {}): Promise<CommunityEntry[]> => {
  const viewer = viewerId && UUID.test(viewerId) ? viewerId : "guest";
  const cached = feedCache.get(viewer);
  if (!fresh && cached && Date.now() - cached.at < 5000) return cached.promise;
  const promise = instance
    .get<{ data: CommunityEntry[] }>("/community/feed", { params: { viewerId: viewer } })
    .then((res) => res.data.data);
  feedCache.set(viewer, { at: Date.now(), promise });
  promise.catch(() => feedCache.delete(viewer));
  return promise;
};

export const toggleLike = async (tripId: string): Promise<CommunityEntry> =>
  (await instance.post<{ data: CommunityEntry }>(`/community/${tripId}/like`)).data.data;

export const rateTrip = async (tripId: string, score: number): Promise<CommunityEntry> =>
  (await instance.post<{ data: CommunityEntry }>(`/community/${tripId}/rate`, { score })).data.data;

export const fetchComments = async (tripId: string, viewerId?: string): Promise<CommunityComment[]> =>
  (await instance.get<{ data: CommunityComment[] }>(`/community/${tripId}/comments`, { params: { viewerId: viewerId && UUID.test(viewerId) ? viewerId : "guest" } })).data.data;

export const addComment = async (tripId: string, body: string): Promise<CommunityComment> =>
  (await instance.post<{ data: CommunityComment }>(`/community/${tripId}/comments`, { body })).data.data;

export const reportTrip = async (tripId: string, reason: string): Promise<void> => {
  await instance.post("/community/reports", { target: "TRIP", targetId: tripId, reason });
};

/** Copy a shared trip into the caller's own planner (a private, editable derived trip). */
export const useSharedTrip = async (tripId: string): Promise<SavedTrip> =>
  (await instance.post<{ data: SavedTrip }>(`/trips/${tripId}/derive`)).data.data;

export const fetchSiteFeedback = async (limit = 20): Promise<SiteFeedbackList> =>
  (await instance.get<{ data: SiteFeedbackList & { mine: null } }>("/feedback", { params: { limit } })).data.data;

export const fetchMyFeedback = async (): Promise<SiteFeedback | null> =>
  (await instance.get<{ data: SiteFeedback | null }>("/me/feedback")).data.data;

export const submitSiteFeedback = async (rating: number, body: string): Promise<SiteFeedback> =>
  (await instance.post<{ data: SiteFeedback }>("/feedback", { rating, body })).data.data;

export const fetchRecentStayReviews = async (limit = 12): Promise<{ data: StayReview[]; summary: RatingSummary }> =>
  (await instance.get<{ data: { data: StayReview[]; summary: RatingSummary } }>("/reviews/recent", { params: { limit } })).data.data;

export const fetchReviewEligibility = async (): Promise<ReviewEligibility[]> =>
  (await instance.get<{ data: ReviewEligibility[] }>("/me/reviews/eligibility")).data.data;

export const createStayReview = async (input: { bookingId: string; rating: number; title?: string; body?: string }): Promise<void> => {
  await instance.post("/reviews", { booking_id: input.bookingId, rating: input.rating, title: input.title, body: input.body });
};

export const updateStayReview = async (id: string, input: { rating: number; title?: string; body?: string }): Promise<void> => {
  await instance.patch(`/reviews/${id}`, input);
};
