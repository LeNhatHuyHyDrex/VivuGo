export type TripStatus = 'DRAFT' | 'PLANNED' | 'UPCOMING' | 'IN_PROGRESS' | 'COMPLETED' | 'ARCHIVED';
export type TripVisibility = 'PRIVATE' | 'UNLISTED' | 'PUBLIC';
export type TripModerationState = 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'HIDDEN';
export type TripItemKind = 'PLACE' | 'RESTAURANT' | 'ACCOMMODATION' | 'ACTIVITY' | 'TRANSPORT' | 'NOTE';

/** Stay data of an ACCOMMODATION item: priced ONCE for the whole stay, never per day. */
export interface TripLodgingInfo {
  nights: number;
  rooms: number;
  checkInDate: string;
  checkOutDate: string;
  pricePerNightMinor: number;
  isPartner?: boolean;
  canBook?: boolean;
  slug?: string;
}

export interface TripItem {
  id: string;
  sourceItemId?: string;
  entityId?: string;
  kind: TripItemKind;
  title: string;
  date: string;
  startTime?: string;
  endTime?: string;
  durationMinutes?: number;
  note?: string;
  /** Total for the whole party (VND has no minor unit: 1 minor = 1 đồng). */
  estimatedCostMinor?: number;
  unitCostMinor?: number;
  quantity?: number;
  costSource?: 'VND_CATALOG' | 'MANUAL' | 'UNKNOWN';
  source: 'AI_GENERATED' | 'USER_EDITED' | 'REFERENCE_ONLY';
  latitude?: number;
  longitude?: number;
  address?: string;
  city?: string;
  rating?: number;
  imageUrl?: string;
  slug?: string;
  rationale?: string;
  /** Provider hours for the planned day and whether the planned time falls inside them. */
  hours?: string;
  openStatus?: 'OPEN' | 'CLOSED' | 'UNKNOWN';
  /** Data source label shown to the user, e.g. "Google Maps". */
  provider?: string;
  travelMinutesFromPrevious?: number;
  distanceMetersFromPrevious?: number;
  lodging?: TripLodgingInfo;
}

export interface TripDayMeta {
  date: string;
  title?: string;
  note?: string;
}

/** Attribution metadata for a derived trip — always references the source. */
export interface DerivedFrom {
  sourceTitle: string;
  sourceOwnerId: string;
  derivedAt: string;
}

export interface Trip {
  id: string;
  ownerId: string;
  title: string;
  destination: string;
  status: TripStatus;
  visibility: TripVisibility;
  moderation: TripModerationState;
  items: TripItem[];
  /** One entry per planned day (including days with no items yet). */
  days?: TripDayMeta[];
  startDate?: string;
  endDate?: string;
  travelers?: number;
  budgetMinor?: number;
  currency?: string;
  sourceTripId?: string;
  sourceVersion?: number;
  derivedFrom?: DerivedFrom;
  fingerprintVersion: 1;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTripInput {
  ownerId: string;
  title: string;
  destination: string;
  items?: TripItem[];
  days?: TripDayMeta[];
  startDate?: string;
  endDate?: string;
  travelers?: number;
  budgetMinor?: number;
}

export interface CustomizeTripInput {
  actorId: string;
  title?: string;
  removeItemIds?: string[];
  addItems?: Array<Omit<TripItem, 'id'> & { id?: string }>;
  itemIds?: string[];
  items?: TripItem[];
  days?: TripDayMeta[];
  startDate?: string;
  endDate?: string;
  travelers?: number;
  budgetMinor?: number;
  mode?: 'MANUAL' | 'AI';
}

export interface TripLineage {
  sourceTripId: string;
  sourceVersion: number;
  derivedTripIds: string[];
}

export interface AiCustomizationProposal {
  sourceTripId: string;
  sourceVersion: number;
  rationale: string;
  proposedItems: TripItem[];
}
