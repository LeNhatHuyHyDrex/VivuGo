import type { Personalization } from "./exploreCatalogService";
import instance from "../utils/AxiosCustomize";

/**
 * Stays search maps the catalog contract (`GET /v1/catalog/items`) into the
 * Stays page view model. Trust/source fields stay attached so the UI never
 * infers booking or provenance from a name, partner flag, or rating alone.
 */
export type Bookability = "DISCOVERY_ONLY" | "VIVUGO_BOOKABLE" | "UNAVAILABLE";
type Freshness = "FRESH" | "STALE" | "UNKNOWN";
type SourceKind = "GOOGLE_PLACES" | "VIVUGO" | "MANUAL_IMPORT" | "UNKNOWN";
type Ownership = "EXTERNAL_DISCOVERY" | "VIVUGO_OWNED";
type VerificationStatus = "UNVERIFIED" | "PENDING" | "VERIFIED";

export interface StayItem {
  personalization?: Personalization;
  id: string;
  slug: string;
  name: string;
  accommodationType?: string;
  description: string;
  city: string;
  addressLine?: string;
  image: string;
  /** Undefined means the backend did not provide a rating; never render it as 0. */
  ratingAvg?: number;
  ratingCount?: number;
  ratingProvenance?: string;
  bookability: Bookability;
  amenities: string[];
  priceFrom?: number;
  /** Original currency of priceFrom. Non-VND values are reference prices, never converted. */
  priceCurrency?: string;
  /** Deliberately sourced only from `cta.canBook === true`. */
  bookable: boolean;
  sourceKind: SourceKind;
  sourceLabel: string;
  ownership: Ownership;
  freshness: Freshness;
  freshnessLabel: string;
  verificationStatus: VerificationStatus;
  detailHref?: string;
  detailIsExternal: boolean;
  website?: string;
  phone?: string;
}

export interface StayQuery {
  sort?: "for_you";
  q?: string;
  city?: string;
  accommodationType?: string;
  bookableOnly?: boolean;
  limit?: number;
  offset?: number;
  signal?: AbortSignal;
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

interface CatalogPolicyRaw {
  key?: string;
  label?: string;
  value?: string;
}

interface CatalogItemRaw {
  personalization?: Personalization;
  id: string;
  slug: string;
  name: string;
  type: string;
  accommodationType?: string;
  description?: string;
  location?: { lat?: number; lng?: number; city?: string; addressLine?: string };
  media?: { url: string; isCover?: boolean }[];
  rating?: { avg?: number; count?: number; provenance?: string };
  amenities?: string[];
  provenance?: {
    source?: {
      kind?: SourceKind;
      providerRef?: string;
      freshness?: Freshness;
      fetchedAt?: string;
    };
    ownership?: Ownership;
    attributionRequired?: boolean;
  };
  trust?: {
    verificationStatus?: VerificationStatus;
    isPartner?: boolean;
    discoveryScore?: number;
  };
  bookability: Bookability;
  cta?: {
    canViewDetails?: boolean;
    canBook?: boolean;
    primaryAction?: string;
  };
  pricing?: { currency?: string; priceFrom?: number | null };
  policies?: CatalogPolicyRaw[];
}

function hasUsableRating(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function sourceLabel(
  kind: SourceKind,
  ownership: Ownership,
  verificationStatus: VerificationStatus,
): string {
  if (kind === "GOOGLE_PLACES") return "Google Maps";
  if (kind === "MANUAL_IMPORT") return "VivuGo tổng hợp";
  return ownership === "VIVUGO_OWNED" ? "Đối tác VivuGo" : "VivuGo";
}

function freshnessLabel(freshness: Freshness): string {
  if (freshness === "FRESH") return "";
  if (freshness === "STALE") return "Thông tin có thể đã cũ";
  return "";
}

function isSyntheticProviderSlug(slug: string): boolean {
  return /^(?:serpapi|google)-/i.test(slug);
}

function policyValue(policies: CatalogPolicyRaw[] | undefined, key: string): string | undefined {
  return policies?.find((policy) => policy.key?.toLowerCase() === key)?.value?.trim() || undefined;
}

function phoneOf(policies: CatalogPolicyRaw[] | undefined): string | undefined {
  const phone = policyValue(policies, "phone");
  return phone && /^\+?[0-9][0-9\s.()-]{5,}$/.test(phone) ? phone : undefined;
}

function verifiedWebsite(policies: CatalogPolicyRaw[] | undefined): string | undefined {
  const website = policies?.find((policy) => policy.key?.toLowerCase() === "website")?.value;
  if (!website) return undefined;
  try {
    const parsed = new URL(website);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

function mapDetailHref(item: CatalogItemRaw): { href?: string; isExternal: boolean } {
  // Provider-generated records are not persisted in the VivuGo catalog. Only
  // use a backend-supplied, valid website for those records; never invent a
  // `/catalog/:slug` route that cannot resolve.
  if (isSyntheticProviderSlug(item.slug)) {
    const website = verifiedWebsite(item.policies);
    return website ? { href: website, isExternal: true } : { isExternal: false };
  }
  return { href: `/catalog/${encodeURIComponent(item.slug)}`, isExternal: false };
}

function mapItem(item: CatalogItemRaw): StayItem {
  const cover = item.media?.find((media) => media.isCover) ?? item.media?.[0];
  const sourceKind = item.provenance?.source?.kind ?? "VIVUGO";
  const ownership = item.provenance?.ownership ?? "EXTERNAL_DISCOVERY";
  const freshness = item.provenance?.source?.freshness ?? "UNKNOWN";
  const verificationStatus = item.trust?.verificationStatus ?? "UNVERIFIED";
  const detail = mapDetailHref(item);
  const ratingCount =
    typeof item.rating?.count === "number" && item.rating.count > 0
      ? item.rating.count
      : undefined;
  const ratingAvg =
    ratingCount && hasUsableRating(item.rating?.avg) && item.rating.avg > 0
      ? item.rating.avg
      : undefined;
  const priceCurrency =
    typeof item.pricing?.currency === "string" && item.pricing.currency.trim()
      ? item.pricing.currency.trim().toUpperCase()
      : undefined;

  return {
    personalization: item.personalization,
    id: item.id,
    slug: item.slug,
    name: item.name,
    accommodationType: item.accommodationType,
    description: item.description ?? "",
    city: item.location?.city ?? "",
    addressLine: item.location?.addressLine,
    image: cover?.url ?? "",
    ratingAvg,
    ratingCount,
    ratingProvenance: item.rating?.provenance,
    bookability: item.bookability,
    amenities: item.amenities ?? [],
    bookable: item.cta?.canBook === true,
    priceCurrency,
    priceFrom:
      typeof item.pricing?.priceFrom === "number" &&
      Number.isFinite(item.pricing.priceFrom) &&
      item.pricing.priceFrom > 0
        ? item.pricing.priceFrom
        : undefined,
    sourceKind,
    sourceLabel: sourceLabel(sourceKind, ownership, verificationStatus),
    ownership,
    freshness,
    freshnessLabel: freshnessLabel(freshness),
    verificationStatus,
    detailHref: detail.href,
    detailIsExternal: detail.isExternal,
    website: verifiedWebsite(item.policies),
    phone: phoneOf(item.policies),
  };
}

export interface StayPage {
  items: StayItem[];
  /** Offset to request next; hasMore tells whether the server has more rows. */
  nextOffset: number;
  hasMore: boolean;
  total: number | null;
}

export async function searchStays(query: StayQuery): Promise<StayPage> {
  const params = new URLSearchParams();
  params.set("type", "ACCOMMODATION");
  if (query.sort) params.set("sort", query.sort);
  if (query.q?.trim()) params.set("q", query.q.trim());
  if (query.city?.trim()) params.set("city", query.city.trim());
  if (query.accommodationType) params.set("accommodation_type", query.accommodationType);
  if (query.bookableOnly) params.set("bookable_only", "true");
  params.set("limit", String(query.limit ?? 24));
  if (query.offset) params.set("offset", String(query.offset));
  const response = await instance.get<{
    data: CatalogItemRaw[];
    meta?: { limit?: number; offset?: number; total?: number; hasMore?: boolean; count?: number };
  }>(`/catalog/items?${params.toString()}`, { signal: query.signal });
  const rows = response.data?.data ?? [];
  const meta = response.data?.meta;
  const offset = typeof meta?.offset === "number" ? meta.offset : query.offset ?? 0;
  // Page by the server's effective limit (it clamps), never by what we asked for.
  const limit = typeof meta?.limit === "number" && meta.limit > 0 ? meta.limit : rows.length;
  return {
    items: rows.map(mapItem),
    nextOffset: offset + (limit || rows.length),
    hasMore: meta?.hasMore === true,
    total: typeof meta?.total === "number" ? meta.total : null,
  };
}
