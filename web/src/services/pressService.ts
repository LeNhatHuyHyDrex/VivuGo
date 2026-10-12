import instance from "../utils/AxiosCustomize";

export interface PressItem {
  title: string;
  excerpt: string;
  image: string | null;
  source: string;
  link: string;
  publishedAt: string;
}

export interface PressFeedResponse {
  data: PressItem[];
  sources: Array<{ name: string; ok: boolean; fetchedAt: string | null }>;
  enabled?: boolean;
}

export const getPressFeed = async (limit = 30, q = ""): Promise<PressFeedResponse> => {
  const res = await instance.get<PressFeedResponse>("/news/press", { params: { limit, q: q || undefined } });
  return res.data;
};
