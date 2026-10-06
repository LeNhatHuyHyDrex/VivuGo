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
    `/booking/accommodations/${accommodationId}/room-types`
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
    `/booking/accommodations/${roomTypeId}/availability`,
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
