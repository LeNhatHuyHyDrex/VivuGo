export type ListingStatus = 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'ACTIVE' | 'SUSPENDED' | 'REJECTED';
export type InventoryStatus = 'OPEN' | 'CLOSED' | 'STOP_SELL';
export type PolicyType = 'CANCELLATION' | 'CHECK_IN_CHECK_OUT' | 'CHILDREN' | 'PETS' | 'PAYMENT' | 'HOUSE_RULES' | 'OTHER';

export interface ListingProfile {
  id: string;
  partnerUserId: string;
  name: string;
  description: string;
  city: string;
  address: string;
  mediaCount: number;
  amenities: string[];
  verificationStatus: 'PENDING' | 'VERIFIED' | 'UNVERIFIED';
  status: ListingStatus;
  readinessPassedAt?: string;
  updatedAt: string;
  slug?: string;
  type?: string;
  lat?: number;
  lng?: number;
  checkInTime?: string;
  checkOutTime?: string;
  bookability?: string;
  /** Partner index only: first cover/ordered photo. */
  coverUrl?: string;
}

export interface RoomType {
  id: string;
  listingId: string;
  name: string;
  description: string;
  maxOccupancy: number;
  maxAdults: number;
  maxChildren: number;
  totalUnits: number;
  /** Nightly price shown before a date-specific rate exists (VND). */
  basePriceMinor?: number;
  archived: boolean;
}

export interface RoomRate {
  id: string;
  roomTypeId: string;
  stayDate: string;
  priceMinor: number;
  currency: 'VND';
  minStayNights: number;
  closedToArrival: boolean;
  closedToDeparture: boolean;
}

export interface RoomInventory {
  id: string;
  roomTypeId: string;
  stayDate: string;
  totalUnits: number;
  bookedUnits: number;
  heldUnits: number;
  status: InventoryStatus;
  version: number;
}

export interface ListingPolicy {
  id: string;
  listingId: string;
  type: PolicyType;
  title: string;
  description: string;
  isRefundable?: boolean;
  freeCancelUntilHours?: number;
}

export type ReadinessRuleKey = 'PROFILE' | 'MEDIA' | 'ROOM' | 'FUTURE_INVENTORY' | 'PRICE' | 'POLICY' | 'VERIFIED_PARTNER';
export interface ReadinessResult {
  listingId: string;
  passed: boolean;
  failedRules: Array<{ key: ReadinessRuleKey; label: string; message: string }>;
  checkedAt: string;
}
