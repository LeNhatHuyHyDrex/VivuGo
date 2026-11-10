import type { AxiosResponse } from "axios";
import instance from "../utils/AxiosCustomize";

/**
 * Reviews client for the target-based contract:
 *   GET  /v1/reviews?target_type&target_id&limit   (published only, with summary)
 *   POST /v1/reviews                               (new reviews are PENDING until moderated)
 *   GET  /v1/reviews/me                            (own reviews, any status, with target)
 *   PATCH /v1/reviews/:id
 */
export type ReviewStatus = "PENDING" | "PUBLISHED" | "HIDDEN" | "REMOVED";
export type ReviewTargetType = "PLACE" | "RESTAURANT" | "ACCOMMODATION";

export interface ReviewAuthor {
  id: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface ReviewView {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  status: ReviewStatus;
  isVerifiedStay: boolean;
  author: ReviewAuthor;
  createdAt: string;
  updatedAt: string;
}

export interface MyReview extends ReviewView {
  target: { type: ReviewTargetType; id: string; name: string; slug: string } | null;
}

export interface ReviewSummary {
  avg: number;
  count: number;
}

export interface TargetReviews {
  reviews: ReviewView[];
  summary: ReviewSummary;
}

export const REVIEW_STATUS_LABEL: Record<ReviewStatus, string> = {
  PENDING: "Đang chờ duyệt",
  PUBLISHED: "Đã đăng",
  HIDDEN: "Đã ẩn",
  REMOVED: "Đã gỡ",
};

export async function fetchTargetReviews(
  targetType: ReviewTargetType,
  targetId: string,
  limit = 50,
): Promise<TargetReviews> {
  const response = await instance.get<{ data?: ReviewView[]; summary?: Partial<ReviewSummary> }>("/reviews", {
    params: { target_type: targetType, target_id: targetId, limit },
  });
  const reviews = Array.isArray(response.data?.data) ? response.data.data : [];
  return {
    reviews,
    summary: {
      avg: Number(response.data?.summary?.avg) || 0,
      count: Number(response.data?.summary?.count) || 0,
    },
  };
}

export interface SubmitReviewInput {
  targetType: ReviewTargetType;
  targetId: string;
  rating: number;
  title?: string;
  body?: string;
}

export async function submitTargetReview(input: SubmitReviewInput): Promise<ReviewView> {
  const response = await instance.post<{ data: ReviewView }>("/reviews", {
    target_type: input.targetType,
    target_id: input.targetId,
    rating: input.rating,
    title: input.title?.trim() || undefined,
    body: input.body?.trim() || undefined,
  });
  return response.data.data;
}

export async function fetchMyReviews(): Promise<MyReview[]> {
  const response = await instance.get<{ data?: MyReview[] }>("/reviews/me");
  return Array.isArray(response.data?.data) ? response.data.data : [];
}

export async function updateReview(
  id: string,
  input: { rating?: number; title?: string; body?: string },
): Promise<ReviewView> {
  const response = await instance.patch<{ data: ReviewView }>(`/reviews/${encodeURIComponent(id)}`, input);
  return response.data.data;
}

/** Back-compat for the dashboard counter: the signed-in user's reviews. */
export const getUserReviews = async (): Promise<AxiosResponse<{ data?: MyReview[] }>> =>
  instance.get<{ data?: MyReview[] }>("/reviews/me");

/** Friendly Vietnamese message for review API failures. */
export function reviewErrorMessage(caught: unknown, fallback = "Không gửi được đánh giá. Vui lòng thử lại sau."): string {
  const response = (caught as { response?: { status?: number; data?: { message?: string | string[]; error?: { message?: string } } } })?.response;
  switch (response?.status) {
    case 409:
      return "Bạn đã đánh giá địa điểm này rồi. Mỗi người chỉ được đánh giá một lần.";
    case 403:
      return "Bạn không thể đánh giá cơ sở do chính mình quản lý.";
    case 404:
      return "Không tìm thấy địa điểm cần đánh giá. Có thể địa điểm đã bị gỡ.";
    case 401:
      return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
    case 400:
    case 422: {
      const raw = response.data?.error?.message ?? response.data?.message;
      const text = Array.isArray(raw) ? raw.join(", ") : raw;
      return text || "Nội dung đánh giá chưa hợp lệ.";
    }
    default:
      return fallback;
  }
}
