import type { ItineraryState } from "../ItineraryDetail/types";
import type { MyBooking } from "../../services/bookingService";

export interface ChecklistItem {
  id: string;
  label: string;
  isCompleted: boolean;
}

export type TripPhase = 'upcoming' | 'ongoing' | 'completed';

export interface TripPlan {
  id: string;
  title: string;
  destination: string;
  dateRange: string;
  /** YYYY-MM-DD of day 1 / last day, used to find the nearest trip. */
  startDate: string;
  endDate: string;
  days: number;
  people: number;
  image: string;
  status: TripPhase;
  /** Read-only readiness checks derived from the saved trip — never hand-ticked. */
  checklist: ChecklistItem[];
  /** Editor-shaped view of the saved trip (points, lodging, meta). */
  state: ItineraryState;
  totalCost: number;
  budget: number;
  /** Live VivuGo booking covering the stay, when there is one. */
  booking?: MyBooking | null;
  raw?: any;
}
