export type CatalogEntityType = 'PLACE' | 'RESTAURANT' | 'ACCOMMODATION';
export type CatalogOwnership = 'EXTERNAL_DISCOVERY' | 'VIVUGO_OWNED';
export type CatalogFreshness = 'FRESH' | 'STALE' | 'UNKNOWN';
export type CatalogBookability =
  | 'DISCOVERY_ONLY'
  | 'VIVUGO_BOOKABLE'
  | 'UNAVAILABLE';
export type CatalogVerification = 'UNVERIFIED' | 'PENDING' | 'VERIFIED';
export type CatalogSourceKind = 'GOOGLE_PLACES' | 'VIVUGO' | 'PARTNER';

export interface CatalogSource {
  kind: CatalogSourceKind;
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
  lat: number;
  lng: number;
  addressLine: string;
  city: string;
}

export interface CatalogMedia {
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
  avg: number;
  count: number;
  provenance: string;
  highlights: string[];
}

export interface CatalogPolicy {
  key: string;
  label: string;
  value: string;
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
  rating: { avg: number; count: number; provenance: string };
  amenities: string[];
  provenance: CatalogProvenance;
  trust: CatalogTrust;
  bookability: CatalogBookability;
  cta: CatalogCta;
  pricing?: CatalogPricing;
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
}

export interface CatalogListResponse {
  data: CatalogItem[];
  meta: { count: number; limit: number; generatedAt: string };
}
