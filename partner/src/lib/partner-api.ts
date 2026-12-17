/**
 * Typed wrappers for the partner-scoped backend (`/v1/partner/*`, `/v1/media/*`).
 * Every call is resolved against the signed-in partner by the backend; nothing here
 * sends a partner id.
 */
import { ApiError, apiClient, cloudinaryUpload, isAuthRequiredError, type SignedUploadTicket, type UploadProgress } from './api-client';

export type ListingStatus = 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'ACTIVE' | 'SUSPENDED' | 'REJECTED';

export interface Listing {
  id: string;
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
  basePriceMinor?: number;
  archived: boolean;
}

export type PolicyType = 'CANCELLATION' | 'CHECK_IN_CHECK_OUT' | 'CHILDREN' | 'PETS' | 'PAYMENT' | 'HOUSE_RULES' | 'OTHER';

export interface Policy {
  id: string;
  listingId: string;
  type: PolicyType;
  title: string;
  description: string;
  isRefundable?: boolean;
  freeCancelUntilHours?: number;
}

export type ReadinessKey = 'PROFILE' | 'MEDIA' | 'ROOM' | 'FUTURE_INVENTORY' | 'PRICE' | 'POLICY' | 'VERIFIED_PARTNER';

export interface Readiness {
  listingId: string;
  passed: boolean;
  failedRules: Array<{ key: ReadinessKey; label: string; message: string }>;
  checkedAt: string;
}

export interface ReviewEvent {
  action: string;
  reason: string | null;
  createdAt: string;
}

export interface MediaAsset {
  id: string;
  url: string;
  width: number | null;
  height: number | null;
  sortOrder: number;
  isCover: boolean;
  moderationState: 'PENDING' | 'APPROVED' | 'REJECTED' | 'NONE';
  rejectionReason: string | null;
  createdAt: string;
}

export interface CalendarDay {
  date: string;
  priceMinor: number | null;
  totalUnits: number | null;
  bookedUnits: number;
  heldUnits: number;
  status: 'OPEN' | 'CLOSED' | 'STOP_SELL' | null;
}

export interface RoomCalendar {
  roomTypeId: string;
  basePriceMinor: number;
  totalUnits: number;
  days: CalendarDay[];
}

export type BookingStatus = 'PENDING_PAYMENT' | 'PAID' | 'CONFIRMED' | 'COMPLETED' | 'EXPIRED' | 'PAYMENT_FAILED' | 'CANCEL_REQUESTED' | 'CANCELLED';

export interface PartnerBooking {
  id: string;
  bookingCode: string;
  accommodationId: string;
  roomTypeId: string;
  status: BookingStatus;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  adults?: number;
  children?: number;
  roomsCount: number;
  totalMinor: number;
  guestName: string;
  guestEmail?: string;
  specialRequest?: string;
  confirmedAt?: string;
  cancelledAt?: string;
  cancelReason?: string;
  /** Settled on the demo checkout: no money moved. */
  demoPayment?: boolean;
}

export interface PartnerApplication {
  id: string;
  businessName: string;
  businessType: string | null;
  status: 'PENDING' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED';
  decisionReason: string | null;
  submittedAt: string | null;
}

export interface PartnerPost {
  id: number;
  title: string;
  excerpt: string;
  image: string | null;
  category: string;
  destination: string | null;
  status: 'PENDING' | 'PUBLISHED' | 'REJECTED' | 'HIDDEN';
  moderationNote: string | null;
  viewCount: number;
  likeCount: number;
  listing: { kind: 'ACCOMMODATION' | 'RESTAURANT'; id: string; name: string; city: string | null } | null;
  createdAt: string;
}

export interface PostListing {
  kind: 'ACCOMMODATION' | 'RESTAURANT';
  id: string;
  name: string;
  city: string | null;
}

export type PayoutStatus = 'REQUESTED' | 'PAID' | 'REJECTED';

export interface PayoutAmounts { count: number; gross: number; commission: number; net: number }

export interface PayoutRecord {
  id: string;
  code: string;
  status: PayoutStatus;
  isDemo: boolean;
  commissionPercent: number;
  gross: number;
  commission: number;
  net: number;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  transferRef: string | null;
  note: string | null;
  requestedAt: string;
  processedAt: string | null;
}

export interface PayoutSummary {
  demo: boolean;
  commissionPercent: number;
  available: PayoutAmounts;
  waiting: PayoutAmounts;
  paidTotal: number;
  bookings: { bookingCode: string; accommodation: string; checkOutDate: string; gross: number; commission: number; net: number }[];
  account: { bankBin: string; bankName: string; accountNumber: string; accountHolder: string; qrImageUrl: string | null } | null;
  banks: { bin: string; name: string }[];
  payouts: PayoutRecord[];
}

type Envelope<T> = { data: T };
const unwrap = async <T,>(p: Promise<Envelope<T>>) => (await p).data;

export const partnerApi = {
  posts: () => unwrap(apiClient.get<Envelope<PartnerPost[]>>('/news/partner/mine')),
  postListings: () => unwrap(apiClient.get<Envelope<PostListing[]>>('/news/partner/listings')),
  createPost: (body: Record<string, unknown>) => unwrap(apiClient.post<Envelope<PartnerPost>>('/news/partner', body)),
  application: () => unwrap(apiClient.get<Envelope<PartnerApplication | null>>('/me/partner-application')),

  payouts: () => unwrap(apiClient.get<Envelope<PayoutSummary>>('/partner/payouts')),
  savePayoutAccount: (body: { bankBin: string; accountNumber: string; accountHolder: string; qrImageUrl: string }) =>
    unwrap(apiClient.put<Envelope<PayoutSummary>>('/partner/payouts/account', body)),
  requestPayout: () => unwrap(apiClient.post<Envelope<PayoutSummary>>('/partner/payouts')),
  /** An image that is not part of a listing gallery: payout QR, post cover. */
  async uploadImage(file: File) {
    const ticket = await unwrap(apiClient.post<Envelope<SignedUploadTicket>>('/media/sign', { owner_type: 'UPLOAD', resource_type: 'image' }));
    return (await cloudinaryUpload(ticket, file)).secure_url;
  },

  listings: () => unwrap(apiClient.get<Envelope<Listing[]>>('/partner/accommodations')),
  listing: (id: string) => unwrap(apiClient.get<Envelope<Listing>>(`/partner/accommodations/${id}`)),
  createListing: (body: Record<string, unknown>) => unwrap(apiClient.post<Envelope<Listing>>('/partner/accommodations', body)),
  updateListing: (id: string, body: Record<string, unknown>) => unwrap(apiClient.patch<Envelope<Listing>>(`/partner/accommodations/${id}`, body)),
  readiness: (id: string) => unwrap(apiClient.get<Envelope<Readiness>>(`/partner/accommodations/${id}/readiness`)),
  submit: (id: string) => unwrap(apiClient.post<Envelope<{ listing: Listing; readiness: Readiness }>>(`/partner/accommodations/${id}/submit`)),
  activate: (id: string) => unwrap(apiClient.post<Envelope<Listing>>(`/partner/accommodations/${id}/activate`)),
  suspend: (id: string) => unwrap(apiClient.post<Envelope<Listing>>(`/partner/accommodations/${id}/suspend`)),
  reviewEvents: (id: string) => unwrap(apiClient.get<Envelope<ReviewEvent[]>>(`/partner/accommodations/${id}/review-events`)),

  rooms: (id: string) => unwrap(apiClient.get<Envelope<RoomType[]>>(`/partner/accommodations/${id}/room-types`)),
  createRoom: (listingId: string, body: Record<string, unknown>) => unwrap(apiClient.post<Envelope<RoomType>>(`/partner/accommodations/${listingId}/room-types`, body)),
  updateRoom: (roomId: string, body: Record<string, unknown>) => unwrap(apiClient.patch<Envelope<RoomType>>(`/partner/room-types/${roomId}`, body)),
  calendar: (roomId: string, from: string, days = 42) => unwrap(apiClient.get<Envelope<RoomCalendar>>(`/partner/room-types/${roomId}/calendar`, { params: { from, days } })),
  setCalendar: (roomId: string, body: { from: string; to: string; price_minor?: number; total_units?: number; status?: 'OPEN' | 'CLOSED' | 'STOP_SELL' }) =>
    unwrap(apiClient.post<Envelope<{ nights: number; skippedNights: number }>>(`/partner/room-types/${roomId}/calendar`, body)),

  policies: (id: string) => unwrap(apiClient.get<Envelope<Policy[]>>(`/partner/accommodations/${id}/policies`)),
  savePolicy: (id: string, body: Record<string, unknown>) => unwrap(apiClient.post<Envelope<Policy>>(`/partner/accommodations/${id}/policies`, body)),

  media: (id: string, ownerType: GalleryOwner = 'ACCOMMODATION') =>
    unwrap(apiClient.get<Envelope<MediaAsset[]>>(`/media/partner/${ownerType === 'RESTAURANT' ? 'restaurants' : 'accommodations'}/${id}`)),
  removeMedia: (mediaId: string) => apiClient.delete(`/media/${mediaId}`),
  setCover: (mediaId: string) => apiClient.patch(`/media/${mediaId}/cover`),
  reorderMedia: (mediaId: string, sortOrder: number) => apiClient.patch(`/media/${mediaId}/order`, { sort_order: sortOrder }),
  async uploadPhoto(listingId: string, file: File, sortOrder: number, onProgress?: (p: UploadProgress) => void, ownerType: GalleryOwner = 'ACCOMMODATION') {
    const ticket = await unwrap(apiClient.post<Envelope<SignedUploadTicket>>('/media/sign', { owner_type: ownerType, owner_id: listingId, resource_type: 'image' }));
    const result = await cloudinaryUpload(ticket, file, { onProgress });
    await apiClient.post('/media/confirm', {
      owner_type: ownerType,
      owner_id: listingId,
      public_id: result.public_id,
      secure_url: result.secure_url,
      resource_type: result.resource_type,
      format: result.format,
      width: result.width,
      height: result.height,
      bytes: result.bytes,
      sort_order: sortOrder,
    });
  },

  bookings: () => unwrap(apiClient.get<Envelope<PartnerBooking[]>>('/partner/bookings')),

  restaurants: () => unwrap(apiClient.get<Envelope<Restaurant[]>>('/partner/restaurants')),
  restaurant: (id: string) => unwrap(apiClient.get<Envelope<Restaurant>>(`/partner/restaurants/${id}`)),
  createRestaurant: (body: Record<string, unknown>) => unwrap(apiClient.post<Envelope<Restaurant>>('/partner/restaurants', body)),
  updateRestaurant: (id: string, body: Record<string, unknown>) => unwrap(apiClient.patch<Envelope<Restaurant>>(`/partner/restaurants/${id}`, body)),
  submitRestaurant: (id: string) => unwrap(apiClient.post<Envelope<Restaurant>>(`/partner/restaurants/${id}/submit`)),
  reservations: (params: { status?: string; restaurant_id?: string; from?: string } = {}) =>
    unwrap(apiClient.get<Envelope<TableReservation[]>>('/partner/reservations', { params })),
  decideReservation: (id: string, action: 'confirm' | 'decline' | 'complete' | 'no-show', note?: string) =>
    unwrap(apiClient.post<Envelope<TableReservation>>(`/partner/reservations/${id}/${action}`, { note })),
};

export type GalleryOwner = 'ACCOMMODATION' | 'RESTAURANT';

export interface ReservationSettings {
  enabled: boolean;
  slots: string[];
  seatsPerSlot: number;
  maxPartySize: number;
  daysAhead: number;
  minNoticeHours: number;
}

export type RestaurantStatus = 'DRAFT' | 'PENDING_REVIEW' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED';

export interface Restaurant {
  id: string;
  slug: string;
  name: string;
  description: string;
  cuisineTypes: string[];
  priceRange: string;
  address: string;
  city: string;
  phone: string;
  openingHours: string;
  lat?: number;
  lng?: number;
  status: RestaurantStatus;
  reviewReason: string | null;
  reservationSettings: ReservationSettings;
  updatedAt: string;
  photos?: number;
  coverUrl?: string;
  pendingReservations?: number;
  checks?: Array<{ key: string; label: string; passed: boolean }>;
}

export type ReservationStatus = 'PENDING' | 'CONFIRMED' | 'DECLINED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW';

export interface TableReservation {
  id: string;
  code: string;
  restaurantId: string;
  restaurantName: string;
  date: string;
  time: string;
  partySize: number;
  guestName: string;
  guestPhone: string;
  note: string | null;
  status: ReservationStatus;
  partnerNote: string | null;
  createdAt: string;
  decidedAt: string | null;
}

export const RESERVATION_STATUS: Record<ReservationStatus, { label: string; tone: string }> = {
  PENDING: { label: 'Chờ xác nhận', tone: 'badge-amber' },
  CONFIRMED: { label: 'Đã xác nhận', tone: 'badge-green' },
  DECLINED: { label: 'Đã từ chối', tone: 'badge-red' },
  CANCELLED: { label: 'Khách huỷ', tone: 'badge-slate' },
  COMPLETED: { label: 'Đã phục vụ', tone: 'badge-sky' },
  NO_SHOW: { label: 'Khách không đến', tone: 'badge-slate' },
};

export const RESTAURANT_STATUS: Record<RestaurantStatus, { label: string; tone: string }> = {
  DRAFT: { label: 'Bản nháp', tone: 'badge-slate' },
  PENDING_REVIEW: { label: 'Chờ duyệt', tone: 'badge-amber' },
  ACTIVE: { label: 'Đang nhận khách', tone: 'badge-green' },
  REJECTED: { label: 'Bị từ chối', tone: 'badge-red' },
  SUSPENDED: { label: 'Tạm ngưng', tone: 'badge-slate' },
};

export function describeError(caught: unknown, fallback: string): string {
  if (caught instanceof ApiError) {
    if (caught.status === 401) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.';
    if (caught.status === 409 || caught.status === 422 || caught.status === 400) return caught.message || fallback;
    if (isAuthRequiredError(caught)) return fallback;
    return caught.message || fallback;
  }
  if (caught instanceof Error && caught.message) return caught.message;
  return fallback;
}

export const ACCOMMODATION_TYPES: Array<{ value: string; label: string; emoji: string }> = [
  { value: 'HOTEL', label: 'Khách sạn', emoji: '🏨' },
  { value: 'RESORT', label: 'Resort', emoji: '🏝️' },
  { value: 'VILLA', label: 'Villa', emoji: '🏡' },
  { value: 'HOMESTAY', label: 'Homestay', emoji: '🛖' },
  { value: 'GUESTHOUSE', label: 'Nhà nghỉ', emoji: '🏠' },
  { value: 'HOSTEL', label: 'Hostel', emoji: '🛏️' },
  { value: 'APARTMENT', label: 'Căn hộ', emoji: '🏢' },
];

export const typeLabel = (value?: string) => ACCOMMODATION_TYPES.find((t) => t.value === value)?.label ?? value ?? 'Lưu trú';

export const LISTING_STATUS: Record<ListingStatus, { label: string; tone: string }> = {
  DRAFT: { label: 'Bản nháp', tone: 'badge-slate' },
  PENDING_REVIEW: { label: 'Chờ duyệt', tone: 'badge-amber' },
  APPROVED: { label: 'Đã duyệt', tone: 'badge-sky' },
  ACTIVE: { label: 'Đang mở bán', tone: 'badge-green' },
  SUSPENDED: { label: 'Tạm dừng', tone: 'badge-slate' },
  REJECTED: { label: 'Bị từ chối', tone: 'badge-red' },
};

export const BOOKING_STATUS: Record<BookingStatus, { label: string; tone: string }> = {
  PENDING_PAYMENT: { label: 'Chờ thanh toán', tone: 'badge-amber' },
  PAID: { label: 'Đã thanh toán', tone: 'badge-sky' },
  CONFIRMED: { label: 'Đã xác nhận', tone: 'badge-green' },
  COMPLETED: { label: 'Hoàn thành', tone: 'badge-slate' },
  EXPIRED: { label: 'Hết hạn', tone: 'badge-slate' },
  PAYMENT_FAILED: { label: 'Thanh toán lỗi', tone: 'badge-red' },
  CANCEL_REQUESTED: { label: 'Yêu cầu huỷ', tone: 'badge-red' },
  CANCELLED: { label: 'Đã huỷ', tone: 'badge-slate' },
};

export const todayIso = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10);
};

export const addDays = (iso: string, days: number) => new Date(new Date(`${iso}T00:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);

export const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL ?? 'http://localhost:3010';
