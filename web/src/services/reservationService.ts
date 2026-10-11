import instance from "../utils/AxiosCustomize";

export interface SlotAvailability {
  time: string;
  remaining: number;
  available: boolean;
}

export interface RestaurantAvailability {
  restaurantId: string;
  name: string;
  date: string;
  maxPartySize: number;
  daysAhead: number;
  slots: SlotAvailability[];
}

export type ReservationStatus = "PENDING" | "CONFIRMED" | "DECLINED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";

export interface TableReservation {
  id: string;
  code: string;
  restaurantId: string;
  restaurantName: string;
  restaurantSlug?: string;
  restaurantAddress?: string;
  restaurantPhone?: string | null;
  date: string;
  time: string;
  partySize: number;
  guestName: string;
  guestPhone: string;
  note: string | null;
  status: ReservationStatus;
  partnerNote: string | null;
  createdAt: string;
}

export const RESERVATION_LABEL: Record<ReservationStatus, string> = {
  PENDING: "Chờ nhà hàng xác nhận",
  CONFIRMED: "Đã xác nhận",
  DECLINED: "Nhà hàng từ chối",
  CANCELLED: "Đã huỷ",
  COMPLETED: "Đã dùng bữa",
  NO_SHOW: "Không đến",
};

export const fetchAvailability = async (restaurant: string, date: string): Promise<RestaurantAvailability> =>
  (await instance.get<{ data: RestaurantAvailability }>(`/restaurants/${encodeURIComponent(restaurant)}/availability`, { params: { date } })).data.data;

export const createReservation = async (
  restaurant: string,
  body: { date: string; time: string; partySize: number; guestName: string; guestPhone: string; note?: string },
): Promise<TableReservation> => (await instance.post<{ data: TableReservation }>(`/restaurants/${encodeURIComponent(restaurant)}/reservations`, body)).data.data;

export const fetchMyReservations = async (): Promise<TableReservation[]> =>
  (await instance.get<{ data: TableReservation[] }>("/me/reservations")).data.data;

export const cancelReservation = async (id: string): Promise<TableReservation> =>
  (await instance.post<{ data: TableReservation }>(`/me/reservations/${id}/cancel`)).data.data;
