import instance from "../utils/AxiosCustomize";

export type ExploreCatalogType = "PLACE" | "RESTAURANT" | "ACCOMMODATION";
export type ExplorePresentationType = "pin" | "food" | "bed";
export type ExploreBookability =
  | "DISCOVERY_ONLY"
  | "VIVUGO_BOOKABLE"
  | "UNAVAILABLE";

export interface Personalization { score: number | null; matchPercent: number | null; reasons: (string | { code: string; label: string })[]; modelVersion: string | null }
export const reasonLabel = (reason: string | { code: string; label: string }) => typeof reason === "string" ? reason : reason.label;

export interface ExploreCatalogItem {
  personalization?: Personalization;
  /** Canonical catalog identity. Never derive an identity from display data. */
  id: string;
  slug: string;
  name: string;
  location: string;
  city: string;
  rating: number | null;
  reviewCount: number | null;
  /** Raw `rating.provenance` from the catalog (rating source), when provided. */
  ratingProvenance?: string;
  imageUrl: string;
  description: string;
  type: ExplorePresentationType;
  category: string;
  accommodationType?: string;
  averagePrice: number | null;
  latitude?: number;
  longitude?: number;
  isHot?: boolean;
  bookability: ExploreBookability;
  canBook: boolean;
  canViewDetails: boolean;
  freshness: "FRESH" | "STALE" | "UNKNOWN";
  attributionRequired: boolean;
}

interface CatalogItemRaw {
  personalization?: Personalization;
  id?: unknown;
  slug?: unknown;
  name?: unknown;
  type?: unknown;
  accommodationType?: unknown;
  description?: unknown;
  location?: {
    lat?: unknown;
    lng?: unknown;
    city?: unknown;
    addressLine?: unknown;
  };
  media?: Array<{ url?: unknown; isCover?: unknown }>;
  rating?: { avg?: unknown; count?: unknown; provenance?: unknown };
  bookability?: unknown;
  cta?: { canViewDetails?: unknown; canBook?: unknown };
  provenance?: {
    source?: { freshness?: unknown };
    attributionRequired?: unknown;
  };
  pricing?: { priceFrom?: unknown };
}

interface CatalogListResponse {
  data?: unknown;
  meta?: { limit?: unknown; total?: unknown; offset?: unknown; hasMore?: unknown; count?: unknown };
}

/** Paging metadata from `GET /v1/catalog/items` (limit is clamped server-side). */
export interface CatalogPageMeta {
  limit: number;
  offset: number;
  total: number | null;
  hasMore: boolean;
  count: number;
}

export interface ExploreCatalogPage {
  items: ExploreCatalogItem[];
  meta: CatalogPageMeta;
}

export interface ExploreCatalogQuery {
  type?: ExploreCatalogType;
  city?: string;
  q?: string;
  accommodationType?: string;
  bookableOnly?: boolean;
  sort?: "for_you";
  limit?: number;
  offset?: number;
}

const CITY_BY_PROVINCE: Record<string, string> = {
  "1": "Hue",
  "2": "Da Nang",
  "3": "Hoi An",
  "4": "Da Lat",
};

export function cityForExploreProvince(province: string): string | undefined {
  return CITY_BY_PROVINCE[province];
}

function finiteCoordinate(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    return undefined;
  }
  return value;
}

function nonEmptyString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function presentationType(type: unknown): ExplorePresentationType | null {
  if (type === "PLACE") return "pin";
  if (type === "RESTAURANT") return "food";
  if (type === "ACCOMMODATION") return "bed";
  return null;
}

export function mapCatalogItem(raw: CatalogItemRaw): ExploreCatalogItem | null {
  const id = nonEmptyString(raw.id);
  const slug = nonEmptyString(raw.slug);
  const name = nonEmptyString(raw.name);
  const type = presentationType(raw.type);

  // A catalog record without its canonical identity cannot safely participate in
  // selection or detail navigation, so do not render it as an Explore item.
  if (!id || !slug || !name || !type) return null;

  const addressLine = nonEmptyString(raw.location?.addressLine);
  const city = nonEmptyString(raw.location?.city);
  const location = [addressLine, city].filter(Boolean).join(", ") || "Chưa cập nhật địa chỉ";
  const cover = raw.media?.find((media) => media?.isCover === true) ?? raw.media?.[0];
  const freshness = raw.provenance?.source?.freshness;
  const rating = finiteNumber(raw.rating?.avg);
  const reviewCount = finiteNumber(raw.rating?.count);
  const averagePrice = finiteNumber(raw.pricing?.priceFrom);
  const bookability =
    raw.bookability === "VIVUGO_BOOKABLE" || raw.bookability === "UNAVAILABLE"
      ? raw.bookability
      : "DISCOVERY_ONLY";

  return {
    personalization: raw.personalization,
    id,
    slug,
    name,
    location,
    city,
    rating,
    reviewCount,
    ratingProvenance: nonEmptyString(raw.rating?.provenance) || undefined,
    imageUrl: nonEmptyString(cover?.url),
    description: nonEmptyString(raw.description),
    type,
    category: nonEmptyString(raw.accommodationType) || String(raw.type),
    accommodationType: nonEmptyString(raw.accommodationType) || undefined,
    averagePrice,
    latitude: finiteCoordinate(raw.location?.lat, -90, 90),
    longitude: finiteCoordinate(raw.location?.lng, -180, 180),
    isHot: rating !== null && rating >= 4.5,
    bookability,
    canBook: raw.cta?.canBook === true,
    canViewDetails: raw.cta?.canViewDetails !== false,
    freshness: freshness === "FRESH" || freshness === "STALE" ? freshness : "UNKNOWN",
    attributionRequired: raw.provenance?.attributionRequired === true,
  };
}

export async function fetchExploreCatalogPage(query: ExploreCatalogQuery): Promise<ExploreCatalogPage> {
  const params = new URLSearchParams();
  params.set("limit", String(query.limit ?? 50));
  if (query.offset) params.set("offset", String(query.offset));
  if (query.sort) params.set("sort", query.sort);
  if (query.type) params.set("type", query.type);
  if (query.city) params.set("city", query.city);
  if (query.q?.trim()) params.set("q", query.q.trim());
  if (query.accommodationType) params.set("accommodation_type", query.accommodationType);
  if (query.bookableOnly) params.set("bookable_only", "true");

  const response = await instance.get<CatalogListResponse>(`/catalog/items?${params.toString()}`);
  const data = Array.isArray(response.data?.data) ? response.data.data : [];
  const items = data
    .map((item) => mapCatalogItem((item ?? {}) as CatalogItemRaw))
    .filter((item): item is ExploreCatalogItem => item !== null);
  const meta = response.data?.meta ?? {};
  const limit = finiteNumber(meta.limit) ?? query.limit ?? 50;
  const offset = finiteNumber(meta.offset) ?? query.offset ?? 0;
  return {
    items,
    meta: {
      limit,
      offset,
      total: finiteNumber(meta.total),
      hasMore: meta.hasMore === true,
      count: finiteNumber(meta.count) ?? data.length,
    },
  };
}

/** First page only. Callers that need more must use fetchExploreCatalogPage. */
export async function fetchExploreCatalog(query: ExploreCatalogQuery): Promise<ExploreCatalogItem[]> {
  return (await fetchExploreCatalogPage(query)).items;
}

export const sourceDisplayLabel = (source?: string | null): string | undefined => ({ GOOGLE_PLACES: 'Google Maps', SERPAPI: 'Google Maps', VIVUGO: 'VivuGo', MANUAL_IMPORT: 'Nguồn tổng hợp' } as Record<string, string>)[source?.toUpperCase() ?? ''];

/** Every place of a city (or of all cities). No text query: that can spend a paid Google lookup. */
export async function fetchAllPlaces(city?: string): Promise<ExploreCatalogItem[]> {
  const items: ExploreCatalogItem[] = [];
  let offset = 0;
  for (let round = 0; round < 8; round += 1) {
    const page = await fetchExploreCatalogPage({ type: "PLACE", city, limit: 50, offset });
    items.push(...page.items);
    offset = page.meta.offset + page.meta.limit;
    if (!page.meta.hasMore) break;
  }
  return items;
}
