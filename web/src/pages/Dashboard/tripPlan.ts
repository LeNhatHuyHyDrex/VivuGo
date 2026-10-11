import type { SavedTrip } from "../../services/itineraryService";
import { bookingForLodging, type MyBooking } from "../../services/bookingService";
import { dateOfDay, totalTripCost, tripToState } from "../ItineraryDetail/itineraryModel";
import type { TripPhase, TripPlan } from "./types";

const FALLBACK_IMAGE = "https://images.unsplash.com/photo-1528127269322-539801943592?q=80&w=800";

const todayLocal = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const formatDay = (iso: string): string => {
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
};

export const phaseOf = (startDate: string, endDate: string, today = todayLocal()): TripPhase =>
  today < startDate ? "upcoming" : today > endDate ? "completed" : "ongoing";

/** Turn a saved trip (GET /v1/trips) into the dashboard card model, with honest readiness checks. */
export function tripPlanFromSaved(trip: SavedTrip, bookings: MyBooking[] = []): TripPlan {
  const state = tripToState(trip);
  const { meta, lodging, points } = state;
  // The last planned day is the day of departure (the stay's check-out).
  const endDate = dateOfDay(meta.startDate, meta.dayCount);
  const totalCost = totalTripCost(state);
  const unknownPrices =
    points.filter((p) => !(Number(p.estimatedCost) > 0)).length + (lodging && !(lodging.total > 0) ? 1 : 0);
  const needsLodging = meta.dayCount > 1;
  const booking = bookingForLodging(bookings, lodging);

  const checklist = [
    ...(needsLodging ? [{ id: "lodging", label: "Đã chọn chỗ ở", isCompleted: !!lodging }] : []),
    ...(lodging?.canBook ? [{ id: "booking", label: booking ? `Đã đặt phòng · ${booking.bookingCode}` : "Chưa đặt phòng", isCompleted: !!booking }] : []),
    {
      id: "prices",
      label: unknownPrices > 0 ? `${unknownPrices} mục chưa có giá` : "Đủ giá mọi mục",
      isCompleted: unknownPrices === 0,
    },
    ...(meta.budget > 0 ? [{ id: "budget", label: "Trong ngân sách", isCompleted: totalCost <= meta.budget }] : []),
  ];

  return {
    id: trip.id,
    title: trip.title || "Chuyến đi",
    destination: meta.destination,
    dateRange: `${formatDay(meta.startDate)} – ${formatDay(endDate)}`,
    startDate: meta.startDate,
    endDate,
    days: meta.dayCount,
    people: meta.travelers,
    image: lodging?.imageUrl || points.find((p) => p.imageUrl)?.imageUrl || FALLBACK_IMAGE,
    status: phaseOf(meta.startDate, endDate),
    checklist,
    state,
    totalCost,
    budget: meta.budget,
    booking,
    raw: trip,
  };
}

/** Trip happening now, else the soonest upcoming one, else the most recently finished. */
export function nearestTrip(trips: TripPlan[]): TripPlan | null {
  if (trips.length === 0) return null;
  const ongoing = trips.filter((t) => t.status === "ongoing").sort((a, b) => a.endDate.localeCompare(b.endDate));
  if (ongoing[0]) return ongoing[0];
  const upcoming = trips.filter((t) => t.status === "upcoming").sort((a, b) => a.startDate.localeCompare(b.startDate));
  if (upcoming[0]) return upcoming[0];
  return [...trips].sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
}
