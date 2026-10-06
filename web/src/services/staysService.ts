import instance from "../utils/AxiosCustomize";

/**
 * Stays search — maps the backend catalog contract (`GET /v1/catalog/items`)
 * into the Stays page view model. Backend already merges VivuGo partner
 * inventory (VERIFIED_PARTNER / VIVUGO_BOOKABLE) with SerpApi/Google discovery
 * results and stamps `bookability` on every item.
 */
export type Bookability = "DISCOVERY_ONLY" | "VERIFIED_PARTNER" | "VIVUGO_BOOKABLE";

export interface StayItem {
  id: string;
  slug: string;
  name: string;
  accommodationType?: string;
  description: string;
  city: string;
  addressLine?: string;
  image: string;
  ratingAvg: number;
  ratingCount: number;
  bookability: Bookability;
  amenities: string[];
  priceFrom?: number;
  bookable: boolean;
  detailHref: string;
}

export interface StayQuery {
  q?: string;
  city?: string;
  accommodationType?: string;
  bookableOnly?: boolean;
  limit?: number;
}

const ACCOMMODATION_LABELS: Record<string, string> = {
  HOTEL: "Khách sạn",
  HOMESTAY: "Homestay",
  VILLA: "Villa",
  RESORT: "Resort",
  HOSTEL: "Nhà nghỉ",
  APARTMENT: "Căn hộ",
  GUESTHOUSE: "Guesthouse",
};

export function accommodationLabel(type?: string): string {
  return type ? ACCOMMODATION_LABELS[type] ?? type : "Lưu trú";
}

interface CatalogItemRaw {
  id: string;
  slug: string;
  name: string;
  type: string;
  accommodationType?: string;
  description?: string;
  location: { city?: string; addressLine?: string };
  media: { url: string; isCover?: boolean }[];
  rating?: { avg?: number; count?: number };
  amenities?: string[];
  bookability: Bookability;
  cta?: { href?: string; enabled?: boolean };
  priceFrom?: number;
}

/** Format a minor-unit price for display; undefined stays undefined. */
function mapPriceFrom(item: CatalogItemRaw): number | undefined {
  return typeof item.priceFrom === "number" && item.priceFrom > 0
    ? item.priceFrom
    : undefined;
}

function mapItem(item: CatalogItemRaw): StayItem {
  const cover = item.media.find((m) => m.isCover) ?? item.media[0];
  return {
    id: item.id,
    slug: item.slug,
    name: item.name,
    accommodationType: item.accommodationType,
    description: item.description ?? "",
    city: item.location?.city ?? "",
    addressLine: item.location?.addressLine,
    image: cover?.url ?? "",
    ratingAvg: item.rating?.avg ?? 0,
    ratingCount: item.rating?.count ?? 0,
    bookability: item.bookability,
    amenities: item.amenities ?? [],
    bookable: item.bookability === "VIVUGO_BOOKABLE",
    priceFrom: mapPriceFrom(item),
    detailHref: item.cta?.href ?? `/hotel/${item.slug}`,
  };
}

export async function searchStays(query: StayQuery): Promise<StayItem[]> {
  const params = new URLSearchParams();
  params.set("type", "ACCOMMODATION");
  if (query.q) params.set("q", query.q);
  if (query.city) params.set("city", query.city);
  if (query.accommodationType) params.set("accommodation_type", query.accommodationType);
  if (query.bookableOnly) params.set("bookable_only", "true");
  params.set("limit", String(query.limit ?? 40));
  const response = await instance.get<{ data: CatalogItemRaw[] }>(`/catalog/items?${params.toString()}`);
  return (response.data?.data ?? []).map(mapItem);
}
