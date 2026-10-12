import type { AxiosResponse } from "axios";
import instance from "../utils/AxiosCustomize";
import { type BackendResponse } from "../types/backend";

// --- Interfaces ---
export interface TestimonialItem {
  id: string;
  name: string;
  role: string;
  initial: string;
  color: string;
  text: string;
  delay: string;
  avatarUrl?: string;
  nameService?: string;
  provinceName?: string;
  rating?: number;
}

export interface BackendReview {
  id: number;
  userId: number;
  userName?: string;
  userImage?: string;
  hotelId: number | null;
  restaurantId: number | null;
  attractionId: number | null;
  type: "HOTEL" | "RESTAURANT" | "ATTRACTION";
  rating: number;
  comment: string;
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
  images: string[];
  nameService?: string;
  provinceName?: string;
}

export interface PaginatedData<T> {
  content: T[];
  page: {
    size: number;
    number: number;
    totalElements: number;
    totalPages: number;
  };
}

const COLORS = ["bgBlue", "bgGreen", "bgPurple", "bgOrange", "bgRed"];

const getInitials = (name: string) => {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
};

const mapBackendToTestimonial = (
  review: BackendReview,
  index: number,
): TestimonialItem => {
  const name = review.userName || "Khách hàng";
  const role =
    review.type === "HOTEL"
      ? "Khách lưu trú"
      : review.type === "RESTAURANT"
        ? "Thực khách"
        : "Khách tham quan";

  return {
    id: review.id.toString(),
    name: name,
    role: role,
    initial: name ? getInitials(name) : "U",
    color: COLORS[index % COLORS.length],
    text: review.comment || "Không có nội dung đánh giá",
    delay: ((index % 3) * 200 + 100).toString(),
    avatarUrl: review.userImage,
    nameService: review.nameService,
    provinceName: review.provinceName,
  };
};

interface SiteFeedbackRow {
  id: string;
  rating: number;
  body: string;
  author?: { displayName?: string | null; avatarUrl?: string | null } | null;
}

/**
 * "Khách hàng nói gì?" shows real published website feedback (GET /v1/feedback),
 * the same entries users leave from the feedback form. No invented fallback quotes.
 */
export const getTestimonials = async (): Promise<
  AxiosResponse<BackendResponse<PaginatedData<TestimonialItem>>>
> => {
  const response = await instance.get<BackendResponse<{ data: SiteFeedbackRow[] }>>(`/feedback?limit=20`);
  const rows = response.data.data?.data ?? [];
  const content: TestimonialItem[] = rows.map((row, index) => {
    const name = row.author?.displayName?.trim() || "Khách hàng VivuGo";
    return {
      id: row.id,
      name,
      role: "Người dùng VivuGo",
      initial: getInitials(name),
      color: COLORS[index % COLORS.length],
      text: row.body,
      delay: ((index % 3) * 200 + 100).toString(),
      avatarUrl: row.author?.avatarUrl ?? undefined,
      rating: row.rating,
    };
  });
  return {
    ...response,
    data: { ...response.data, status: 200, data: { content } },
  } as AxiosResponse<BackendResponse<PaginatedData<TestimonialItem>>>;
};
