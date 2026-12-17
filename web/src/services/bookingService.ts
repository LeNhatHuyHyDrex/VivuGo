import instance from "../utils/AxiosCustomize";

/**
 * Stays booking client — wraps the documented /v1/booking contract:
 * room types → availability → create booking (inventory hold server-side,
 * idempotency-key enforced) → pay → confirm. PayOS checkout is created by the
 * backend payment module; the web client only opens its checkout URL.
 */

export interface RoomType {
  id: string;
  name: string;
  description: string;
  maxOccupancy: number;
  maxAdults: number;
  maxChildren: number;
  bedConfig: string;
  basePriceMinor: number;
  currency: string;
  sizeSqm: number | null;
  amenities: string[];
  totalUnits: number;
}

export interface AvailabilityResult {
  available: boolean;
  nights?: number;
  totalPriceMinor?: number;
  currency?: string;
  message?: string;
  /** Nightly price of each night of the stay (date overrides already applied). */
  nightly?: Array<{ date: string; priceMinor: number }>;
}

export interface BookingRecord {
  id: string;
  bookingCode: string;
  status: string;
  accommodationId: string;
  roomTypeId: string;
  checkInDate: string;
  checkOutDate: string;
  roomsCount: number;
  totalMinor: number;
  currency?: string;
  expiresAt?: string;
}

export interface BookingCreateInput {
  accommodationId: string;
  roomTypeId: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  roomsCount: number;
  guestName: string;
  guestEmail: string;
  specialRequest?: string;
}

function randomIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `web-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export async function fetchRoomTypes(accommodationId: string): Promise<RoomType[]> {
  const response = await instance.get<{ data: RoomType[] }>(
    `/accommodations/${accommodationId}/room-types`
  );
  return response.data?.data ?? [];
}

export async function checkAvailability(
  roomTypeId: string,
  checkIn: string,
  checkOut: string,
  rooms = 1
): Promise<AvailabilityResult> {
  // Backend contract: { available, nights, subtotal: { amountMinor, currency } }.
  const response = await instance.get<{
    data: {
      available: boolean;
      nights?: number;
      subtotal?: { amountMinor: number; currency?: string };
      days?: Array<{ stayDate: string; price: { amountMinor: number } }>;
    };
  }>(`/accommodations/${roomTypeId}/availability`, {
    params: { check_in: checkIn, check_out: checkOut, rooms: String(rooms) },
  });
  const data = response.data?.data;
  if (!data) return { available: false };
  return {
    available: data.available,
    nights: data.nights,
    totalPriceMinor: data.subtotal?.amountMinor,
    currency: data.subtotal?.currency,
    nightly: data.days?.map((day) => ({ date: day.stayDate, priceMinor: day.price.amountMinor })),
  };
}

export async function createBooking(input: BookingCreateInput): Promise<BookingRecord> {
  // Backend contract (POST /v1/bookings) reads snake_case fields.
  const body = {
    accommodation_id: input.accommodationId,
    room_type_id: input.roomTypeId,
    check_in: input.checkIn,
    check_out: input.checkOut,
    adults: input.adults,
    children: input.children,
    rooms_count: input.roomsCount,
    guest_name: input.guestName,
    guest_email: input.guestEmail,
    special_request: input.specialRequest,
  };
  const response = await instance.post<{ data: BookingRecord }>("/bookings", body, {
    headers: { "idempotency-key": randomIdempotencyKey() },
  });
  return response.data?.data;
}

export async function getBooking(id: string): Promise<BookingRecord> {
  const response = await instance.get<{ data: BookingRecord }>(`/bookings/${id}`);
  return response.data?.data;
}

export interface PaymentRecord {
  id: string;
  bookingId: string;
  provider: "PAYOS" | "MOCK";
  status: "PENDING" | "PROCESSING" | "SUCCESS" | "FAILED" | "EXPIRED";
  amountMinor: number;
  currency: string;
  checkoutUrl?: string;
  qrPayload?: string;
  expiresAt?: string;
}

/** Create (or reuse the pending) payment for a booking. Idempotent per booking. */
export async function createPayment(bookingId: string): Promise<PaymentRecord> {
  const response = await instance.post<{ data: PaymentRecord }>(
    "/payments",
    { booking_id: bookingId },
    { headers: { "idempotency-key": `payment-${bookingId}` } },
  );
  return response.data?.data;
}

/** Test-environment only: backend rejects this unless PAYMENT_ENVIRONMENT=mock. */
export async function simulatePaymentSuccess(paymentId: string): Promise<PaymentRecord> {
  const response = await instance.post<{ data: PaymentRecord }>(`/payments/${paymentId}/simulate-success`);
  return response.data?.data;
}

export type PaymentMode = "DEMO" | "REAL";

/** Whether paying right now costs real money. */
export async function getPaymentMode(): Promise<PaymentMode> {
  const response = await instance.get<{ data: { mode: PaymentMode } }>("/payments/mode");
  return response.data?.data?.mode === "REAL" ? "REAL" : "DEMO";
}

export interface DemoPayment {
  bookingCode: string;
  amountMinor: number;
  paid: boolean;
  payable: boolean;
  expiresAt?: string;
}

export async function getDemoPayment(id: string, token: string): Promise<DemoPayment> {
  const response = await instance.get<{ data: DemoPayment }>(`/payments/demo/${id}`, { params: { t: token } });
  return response.data.data;
}

export async function confirmDemoPayment(id: string, token: string): Promise<DemoPayment> {
  const response = await instance.post<{ data: DemoPayment }>(`/payments/demo/${id}/confirm`, { t: token });
  return response.data.data;
}

/** Ask the backend to pull the real payment status from the provider (returns null if none). */
export async function syncPayment(bookingId: string): Promise<PaymentRecord | null> {
  const response = await instance.post<{ data: PaymentRecord | null }>("/payments/sync", { booking_id: bookingId });
  return response.data?.data ?? null;
}

export async function cancelBooking(id: string, reason: string): Promise<BookingRecord> {
  const response = await instance.post<{ data: BookingRecord }>(`/bookings/${id}/cancel`, { reason });
  return response.data?.data;
}

/** Backend error message (envelope or Nest default) or a fallback. */
export function bookingErrorMessage(caught: unknown, fallback: string): string {
  const data = (caught as { response?: { data?: { message?: string | string[]; error?: { message?: string } } } })?.response?.data;
  const message = data?.error?.message ?? data?.message;
  return (Array.isArray(message) ? message.join(", ") : message) || fallback;
}

/** Shape returned by GET /v1/bookings (list of the signed-in user's bookings). */
export interface MyBooking {
  id: string;
  bookingCode: string;
  status: string;
  accommodationId: string;
  checkInDate: string;
  checkOutDate: string;
  roomsCount: number;
  totalMinor: number;
  accommodationName?: string;
  accommodationSlug?: string;
  nights?: number;
  adults?: number;
  children?: number;
  guestName?: string;
  expiresAt?: string;
  cancelReason?: string;
  /** Settled on the demo checkout: no money moved. */
  demoPayment?: boolean;
}

export async function listMyBookings(): Promise<MyBooking[]> {
  const response = await instance.get<{ data: MyBooking[] }>("/bookings");
  return Array.isArray(response.data?.data) ? response.data.data : [];
}

const LIVE_STATUSES = new Set(["PENDING_PAYMENT", "PAID", "CONFIRMED", "COMPLETED", "CANCEL_REQUESTED"]);

export const BOOKING_STATUS_LABEL: Record<string, string> = {
  PENDING_PAYMENT: "Chờ thanh toán",
  PAID: "Đã thanh toán",
  CONFIRMED: "Đã xác nhận",
  COMPLETED: "Đã hoàn tất",
  CANCEL_REQUESTED: "Đang yêu cầu hủy",
  CANCELLED: "Đã hủy",
  EXPIRED: "Đã hết hạn giữ phòng",
  PAYMENT_FAILED: "Thanh toán thất bại",
};

/** The live booking that covers this lodging stay (same property, same check-in), if any. */
export function bookingForLodging(
  bookings: MyBooking[],
  lodging: { entityId?: string | number; checkInDate: string } | null,
): MyBooking | null {
  if (!lodging?.entityId) return null;
  return (
    bookings.find(
      (b) =>
        LIVE_STATUSES.has(b.status) &&
        String(b.accommodationId) === String(lodging.entityId) &&
        b.checkInDate === lodging.checkInDate,
    ) ?? null
  );
}
