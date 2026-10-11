export interface CostBreakdown {
  accommodation: number;
  food: number;
  activities: number;
  services: number;
  total: number;
}

export interface RoutePoint {
  id: string;
  entityId?: number | string;
  name: string;
  lat: number;
  lng: number;
  latitude?: number; // For BE compatibility
  longitude?: number; // For BE compatibility
  time: string; // HH:mm format
  endTime?: string; // HH:mm format
  durationMinutes?: number;
  type: 'hotel' | 'restaurant' | 'attraction' | 'shopping' | 'other';
  imageUrl?: string;
  day: number;
  description?: string;
  address?: string;
  city?: string;
  note?: string;
  rating?: number;
  estimatedCost?: number;
  /** VND catalog price | manual user edit | unknown ("Chưa có giá"). Never invented. */
  costSource?: 'VND_CATALOG' | 'MANUAL' | 'UNKNOWN';
  costNote?: string;
  costBreakdown?: CostBreakdown;
  tips?: string | string[];
  galleryImages?: string[];
  reviewCount?: number;
  pricePerNight?: number;
  nights?: number;
  /** Catalog unit price (per person) and the party size it was multiplied by. */
  unitCost?: number;
  quantity?: number;
  /** Travel from the previous stop of the same day, as planned by the backend. */
  travelMinutes?: number;
  travelMeters?: number;
  slug?: string;
  /** Provider opening hours for that day (only when known) and the verdict for the planned time. */
  hours?: string;
  openStatus?: 'OPEN' | 'CLOSED' | 'UNKNOWN';
  /** Where this venue's data comes from, e.g. "Google Maps". */
  provider?: string;
  alternatives?: Omit<RoutePoint, 'id' | 'day' | 'time' | 'endTime'>[];
}

/**
 * ONE stay for the whole trip. Priced once (`total`), never repeated per day:
 * the traveller drops bags here, leaves from here each morning and returns each night.
 */
export interface LodgingStay {
  entityId?: string;
  slug?: string;
  name: string;
  address: string;
  city?: string;
  lat?: number;
  lng?: number;
  imageUrl?: string;
  rating?: number;
  nights: number;
  rooms: number;
  checkInDate: string;
  checkOutDate: string;
  pricePerNight: number;
  total: number;
  costSource: 'VND_CATALOG' | 'MANUAL' | 'UNKNOWN';
  costNote?: string;
  /** VivuGo partner with live inventory: the UI offers "Đặt phòng". */
  isPartner: boolean;
  canBook: boolean;
}

export interface TripMeta {
  title: string;
  destination: string;
  /** YYYY-MM-DD of day 1. */
  startDate: string;
  dayCount: number;
  travelers: number;
  /** Planned budget in VND (0 = not set). */
  budget: number;
  status: 'DRAFT' | 'PUBLISHED';
  reason?: string;
  dayThemes: Record<number, string>;
  /** Why the AI arranged each day the way it did (stored in the trip day note). */
  dayWhy: Record<number, string>;
  /** Forecast the plan was made with (not persisted; saved trips fetch a live forecast). */
  dayWeather: Record<number, { temp: number; rain: number }>;
  warnings: string[];
}

export interface ItineraryState {
  points: RoutePoint[];
  lodging: LodgingStay | null;
  meta: TripMeta;
}


export interface TravelMetric {
  distance: string;
  duration: number;
  note?: 'same-place' | 'unknown-coords';
}
