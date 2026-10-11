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
}

export interface BookingRecord {
  id: string;
  status: string;
  accommodationId: string;
  roomTypeId: string;
  checkIn: string;
  checkOut: string;
  roomsCount: number;
  totalAmountMinor?: number;
  currency?: string;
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
  const response = await instance.get<{ data: AvailabilityResult }>(
    `/accommodations/${roomTypeId}/availability`,
    { params: { check_in: checkIn, check_out: checkOut, rooms: String(rooms) } }
  );
  return response.data?.data ?? { available: false };
}

export async function createBooking(input: BookingCreateInput): Promise<BookingRecord> {
  const response = await instance.post<{ data: BookingRecord }>("/bookings", input, {
    headers: { "idempotency-key": randomIdempotencyKey() },
  });
  return response.data?.data;
}

export async function getBooking(id: string): Promise<BookingRecord> {
  const response = await instance.get<{ data: BookingRecord }>(`/bookings/${id}`);
  return response.data?.data;
}

export async function markBookingPaid(id: string): Promise<BookingRecord> {
  const response = await instance.post<{ data: BookingRecord }>(`/bookings/${id}/pay`);
  return response.data?.data;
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
