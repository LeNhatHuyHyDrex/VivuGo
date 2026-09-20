export type TripStatus = 'DRAFT' | 'PLANNED' | 'UPCOMING' | 'IN_PROGRESS' | 'COMPLETED' | 'ARCHIVED';
export type TripVisibility = 'PRIVATE' | 'UNLISTED' | 'PUBLIC';
export type TripModerationState = 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'HIDDEN';
export type TripItemKind = 'PLACE' | 'RESTAURANT' | 'ACCOMMODATION' | 'ACTIVITY' | 'TRANSPORT' | 'NOTE';

export interface TripItem {
  id: string;
  sourceItemId?: string;
  entityId?: string;
  kind: TripItemKind;
  title: string;
  date: string;
  startTime?: string;
  note?: string;
  source: 'AI_GENERATED' | 'USER_EDITED' | 'REFERENCE_ONLY';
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
}

export interface CustomizeTripInput {
  actorId: string;
  title?: string;
  removeItemIds?: string[];
  addItems?: Array<Omit<TripItem, 'id'> & { id?: string }>;
  itemIds?: string[];
  items?: TripItem[];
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
