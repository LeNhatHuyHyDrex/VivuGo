export type NewsAuthorType = "EDITORIAL" | "USER" | "PARTNER";
export type NewsStatus = "PENDING" | "PUBLISHED" | "REJECTED" | "HIDDEN";
export type NewsSort = "recommended" | "latest" | "popular";

export interface NewsAuthor {
  type: NewsAuthorType;
  name: string;
  avatarUrl: string | null;
}

export interface NewsListingLink {
  kind: "ACCOMMODATION" | "RESTAURANT";
  id: string;
  slug: string;
  name: string;
  city: string | null;
}

export interface NewsAttachedTrip {
  id: string;
  title: string;
  destinationSummary: string | null;
  startDate: string | null;
  endDate: string | null;
  ownerName: string | null;
  likeCount: number;
  useCount: number;
}

export interface NewsItem {
  id: number;
  title: string;
  excerpt: string;
  content?: string;
  image: string | null;
  category: string;
  destination?: string | null;
  readTime: string;
  isFeatured: boolean;
  authorName?: string;
  author?: NewsAuthor;
  authorType?: NewsAuthorType;
  viewCount?: number;
  likeCount?: number;
  liked?: boolean;
  status?: NewsStatus | string;
  moderationNote?: string | null;
  listing?: NewsListingLink | null;
  attachedTrips?: NewsAttachedTrip[];
  publishedAt?: string | null;
  createdAt: string;
  updatedAt?: string;
  date?: string; // mapped on frontend from createdAt
}
