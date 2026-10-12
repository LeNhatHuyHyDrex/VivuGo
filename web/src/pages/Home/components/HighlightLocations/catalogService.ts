import instance from "../../../../utils/AxiosCustomize";

export type CatalogEntityType = "PLACE" | "RESTAURANT" | "ACCOMMODATION";
export type CatalogBookability = "DISCOVERY_ONLY" | "VIVUGO_BOOKABLE" | "UNAVAILABLE";

export interface FeaturedLocation {
  id: string;
  slug: string;
  name: string;
  type: CatalogEntityType;
  description: string;
  city: string;
  addressLine: string;
  imageUrl?: string;
  rating?: number;
  reviewCount?: number;
  bookability: CatalogBookability;
  freshness: "FRESH" | "STALE" | "UNKNOWN";
  priceFrom?: number;
}

interface CatalogItemResponse {
  id?: string;
  slug?: string;
  name?: string;
  type?: CatalogEntityType;
  description?: string;
  location?: { city?: string; addressLine?: string };
  media?: Array<{ url?: string }>;
  rating?: { avg?: number; count?: number };
  bookability?: CatalogBookability;
  provenance?: { source?: { freshness?: FeaturedLocation["freshness"] } };
  pricing?: { priceFrom?: number };
}

interface CatalogResponse {
  data?: CatalogItemResponse[];
}

function mapCatalogItem(item: CatalogItemResponse): FeaturedLocation | null {
  if (!item.id || !item.slug || !item.name || !item.type) return null;

  const imageUrl = item.media?.find((media) => typeof media.url === "string" && media.url.length > 0)?.url;
  const freshness = item.provenance?.source?.freshness ?? "UNKNOWN";
  const rating = typeof item.rating?.avg === "number" && item.rating.avg > 0 ? item.rating.avg : undefined;
  const reviewCount = typeof item.rating?.count === "number" && item.rating.count > 0 ? item.rating.count : undefined;
  const priceFrom = typeof item.pricing?.priceFrom === "number" && item.pricing.priceFrom > 0
    ? item.pricing.priceFrom
    : undefined;

  return {
    id: item.id,
    slug: item.slug,
    name: item.name,
    type: item.type,
    description: item.description?.trim() ?? "",
    city: item.location?.city?.trim() ?? "",
    addressLine: item.location?.addressLine?.trim() ?? "",
    imageUrl,
    rating,
    reviewCount,
    bookability: item.bookability ?? "UNAVAILABLE",
    freshness,
    priceFrom,
  };
}

export async function getFeaturedLocations(options: {
  city?: string;
  limit?: number;
  signal?: AbortSignal;
} = {}): Promise<FeaturedLocation[]> {
  // Home (no city filter): admin-curated list first; fall back to the automatic list when it is empty.
  if (!options.city?.trim()) {
    try {
      const curated = await instance.get<CatalogResponse>("/featured/home-highlights", { signal: options.signal });
      const items = (curated.data?.data ?? []).map(mapCatalogItem).filter((item): item is FeaturedLocation => item !== null);
      if (items.length > 0) return items;
    } catch (error) {
      if (options.signal?.aborted) throw error;
    }
  }
  const params = new URLSearchParams();
  if (options.city?.trim()) params.set("city", options.city.trim());
  params.set("limit", String(options.limit ?? 10));

  const response = await instance.get<CatalogResponse>(`/catalog/items?${params.toString()}`, {
    signal: options.signal,
  });

  return (response.data?.data ?? []).map(mapCatalogItem).filter((item): item is FeaturedLocation => item !== null);
}
