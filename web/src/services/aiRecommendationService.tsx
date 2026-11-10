/**
 * Một gợi ý hiển thị trong mục "Gợi ý nổi bật".
 * `score` và `reasons` chỉ có khi mô hình cá nhân hóa (sau này) trả về — UI chỉ hiện khi có.
 * Hiện chưa có endpoint gợi ý cá nhân hóa nên nguồn dữ liệu là catalog thật.
 */
export interface AIRecommendation {
  id: string;
  slug: string;
  name: string;
  image: string;
  rank?: number;
  /** Điểm phù hợp 0-100 từ mô hình cá nhân hóa; không bịa khi chưa có. */
  score?: number;
  reasons?: string[];
}
