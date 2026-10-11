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
}

export interface PartnerApplication {
  id: string;
  businessName: string;
  businessType: string | null;
  status: 'PENDING' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED';
  decisionReason: string | null;
  submittedAt: string | null;
}

type Envelope<T> = { data: T };
const unwrap = async <T,>(p: Promise<Envelope<T>>) => (await p).data;

export const partnerApi = {
  application: () => unwrap(apiClient.get<Envelope<PartnerApplication | null>>('/me/partner-application')),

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

  media: (id: string) => unwrap(apiClient.get<Envelope<MediaAsset[]>>(`/media/partner/accommodations/${id}`)),
  removeMedia: (mediaId: string) => apiClient.delete(`/media/${mediaId}`),
  setCover: (mediaId: string) => apiClient.patch(`/media/${mediaId}/cover`),
  reorderMedia: (mediaId: string, sortOrder: number) => apiClient.patch(`/media/${mediaId}/order`, { sort_order: sortOrder }),
  async uploadPhoto(listingId: string, file: File, sortOrder: number, onProgress?: (p: UploadProgress) => void) {
    const ticket = await unwrap(apiClient.post<Envelope<SignedUploadTicket>>('/media/sign', { owner_type: 'ACCOMMODATION', owner_id: listingId, resource_type: 'image' }));
    const result = await cloudinaryUpload(ticket, file, { onProgress });
    await apiClient.post('/media/confirm', {
      owner_type: 'ACCOMMODATION',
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
