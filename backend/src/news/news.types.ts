/** Public news article shape — mirrors the web `NewsItem` contract. */
export interface NewsItem {
  id: number;
  title: string;
  excerpt: string;
  content: string;
  image: string | null;
  category: string;
  readTime: string | null;
  isFeatured: boolean;
  authorName: string | null;
  viewCount: number;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface NewsPage {
  content: NewsItem[];
  page: {
    size: number;
    number: number;
    totalElements: number;
    totalPages: number;
  };
}
