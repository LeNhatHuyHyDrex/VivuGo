import instance from "../utils/AxiosCustomize";
import { fetchMyReviews, type ReviewStatus, type ReviewTargetType } from "./reviewService";

/** One row of "Đánh giá của tôi": the three places a user can leave a rating, in one shape. */
export interface MyEntry {
  id: string;
  type: ReviewTargetType | "SITE" | "TRIP";
  name: string;
  link: string | null;
  rating: number;
  title: string | null;
  body: string | null;
  status: ReviewStatus;
  createdAt: string;
}

interface SiteFeedback {
  id: string;
  rating: number;
  body: string;
  status: ReviewStatus;
  createdAt: string;
}

interface TripRating {
  tripId: string;
  title: string;
  score: number;
  createdAt: string;
}

export async function fetchAllMyReviews(): Promise<MyEntry[]> {
  const [reviews, feedback, trips] = await Promise.all([
    fetchMyReviews(),
    instance.get<{ data?: SiteFeedback | null }>("/me/feedback").then((r) => r.data?.data ?? null),
    instance.get<{ data?: TripRating[] }>("/community/my-ratings").then((r) => r.data?.data ?? []),
  ]);

  const entries: MyEntry[] = reviews.map((r) => ({
    id: r.id,
    type: r.target?.type ?? "PLACE",
    name: r.target?.name ?? "Địa điểm không còn khả dụng",
    link: r.target ? `/catalog/${encodeURIComponent(r.target.slug)}` : null,
    rating: r.rating,
    title: r.title,
    body: r.body,
    status: r.status,
    createdAt: r.createdAt,
  }));
  if (feedback) {
    entries.push({
      id: feedback.id,
      type: "SITE",
      name: "Trang web VivuGo",
      link: "/review?tab=site",
      rating: feedback.rating,
      title: null,
      body: feedback.body,
      status: feedback.status,
      createdAt: feedback.createdAt,
    });
  }
  for (const t of trips) {
    entries.push({
      id: t.tripId,
      type: "TRIP",
      name: t.title,
      link: "/review?tab=trips",
      rating: t.score,
      title: null,
      body: null,
      status: "PUBLISHED",
      createdAt: t.createdAt,
    });
  }
  return entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export const updateSiteFeedback = (rating: number, body: string) => instance.post("/feedback", { rating, body });

export const rateTrip = (tripId: string, score: number) =>
  instance.post(`/community/${encodeURIComponent(tripId)}/rate`, { score });
