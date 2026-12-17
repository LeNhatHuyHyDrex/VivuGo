export type CatalogEntityType = 'PLACE' | 'RESTAURANT' | 'ACCOMMODATION';
export type CatalogOwnership = 'EXTERNAL_DISCOVERY' | 'VIVUGO_OWNED';
export type CatalogFreshness = 'FRESH' | 'STALE' | 'UNKNOWN';
export type CatalogBookability =
  | 'DISCOVERY_ONLY'
  | 'VIVUGO_BOOKABLE'
  | 'UNAVAILABLE';
export type CatalogVerification = 'UNVERIFIED' | 'PENDING' | 'VERIFIED';
export type CatalogSourceKind = 'GOOGLE_PLACES' | 'VIVUGO' | 'MANUAL_IMPORT';

export interface CatalogSource {
  kind: CatalogSourceKind;
  provider?: 'SERPAPI' | 'GOOGLE_PLACES';
  providerRef?: string;
  fetchedAt: string;
  freshness: CatalogFreshness;
}

export interface CatalogProvenance {
  source: CatalogSource;
  ownership: CatalogOwnership;
  attributionRequired: boolean;
}

export interface CatalogTrust {
  verificationStatus: CatalogVerification;
  isPartner: boolean;
  discoveryScore: number;
}

export interface CatalogLocation {
  lat: number | null;
  lng: number | null;
  addressLine: string;
  city: string;
}

export interface CatalogMedia {
  provenance?: string;
  url: string;
  width: number;
  height: number;
  alt: string;
}

export interface CatalogCta {
  canViewDetails: boolean;
  canBook: boolean;
  primaryAction: 'VIEW_DETAILS' | 'BOOK' | 'UNAVAILABLE';
  reason?: 'DISCOVERY_ONLY' | 'STALE' | 'INVENTORY_UNAVAILABLE';
}

/** Lowest published room rate (major units) for bookable accommodations. */
export interface CatalogPricing {
  currency: string;
  priceFrom: number;
}

export interface CatalogReviewSummary {
  avg: number | null;
  count: number | null;
  provenance: string;
  highlights: string[];
}

export interface CatalogPolicy {
  key: string;
  label: string;
  value: string;
}

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

/** Only what the provider actually returned — never inferred. */
export interface CatalogOpeningHours {
  /** Provider's short status text, e.g. "Open ⋅ Closes 10 PM". */
  summary?: string;
  weekly?: Partial<Record<Weekday, string>>;
}

export interface CatalogItem {
  id: string;
  slug: string;
  name: string;
  type: CatalogEntityType;
  accommodationType?: 'HOTEL' | 'HOMESTAY' | 'VILLA' | 'RESORT' | 'HOSTEL' | 'APARTMENT' | 'GUESTHOUSE';
  description: string;
  location: CatalogLocation;
  media: CatalogMedia[];
  rating: { avg: number | null; count: number | null; provenance: string };
  amenities: string[];
  provenance: CatalogProvenance;
  trust: CatalogTrust;
  bookability: CatalogBookability;
  cta: CatalogCta;
  pricing?: CatalogPricing;
  openingHours?: CatalogOpeningHours;
  /** Price range typed by the restaurant, e.g. "60.000–200.000đ". */
  priceRange?: string;
  /** Provider categories (lower-case), used for indoor/outdoor reasoning. */
  categories?: string[];
  ranking: { score: number; reasons: string[] };
  reviewSummary: CatalogReviewSummary;
  policies: CatalogPolicy[];
}

export interface CatalogListQuery {
  type?: CatalogEntityType;
  city?: string;
  q?: string;
  accommodationType?: CatalogItem['accommodationType'];
  bookableOnly?: boolean;
  limit?: number;
  offset?: number;
}

export interface CatalogListResponse {
  data: CatalogItem[];
  meta: {
    count: number;
    limit: number;
    generatedAt: string;
    /** Pagination (present on filtered/ranked lists): total matches before paging. */
    total?: number;
    offset?: number;
    hasMore?: boolean;
  };
}
