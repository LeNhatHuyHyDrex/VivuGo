export type AiToolName = 'catalog.search' | 'catalog.get' | 'weather.get' | 'availability.get' | 'ranking.score' | 'plan.suggest_replacements' | 'plan.estimate_price' | 'plan.review_budget';
export type ProvenanceFreshness = 'FRESH' | 'STALE' | 'UNKNOWN';

export interface ToolProvenance { source: string; freshness: ProvenanceFreshness; fetchedAt: string; providerRef?: string; }
export interface ToolResult<T> { tool: AiToolName; data: T; provenance: ToolProvenance; traceId: string; }
export interface PlannerRequest { destination: string; startDate: string; endDate: string; travelers: number; budgetMinor: number; currency: 'VND'; preferences: string[]; transport: 'WALK' | 'MOTORBIKE' | 'CAR' | 'PUBLIC_TRANSIT'; entityIds?: string[]; }
export interface PlannerItem {
  entityId: string;
  title: string;
  type: 'PLACE' | 'RESTAURANT' | 'ACCOMMODATION';
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes?: number;
  /** Total for the whole party (unit price x travelers); 0 when the price is unknown. */
  estimatedCostMinor: number;
  unitCostMinor?: number;
  quantity?: number;
  costSource: 'VND_CATALOG' | 'UNKNOWN';
  costNote?: string;
  lat: number | null;
  lng: number | null;
  address?: string;
  city?: string;
  rating?: number | null;
  slug?: string;
  imageUrl?: string | null;
  travelMinutesFromPrevious?: number | null;
  distanceMetersFromPrevious?: number | null;
  rationale?: string;
  /** Provider hours for that day, only when the provider returned them. */
  hours?: string;
  /** OPEN/CLOSED only when provider hours make it certain at the planned time. */
  openStatus?: 'OPEN' | 'CLOSED' | 'UNKNOWN';
  source: ToolProvenance;
}
/** ONE stay for the whole trip — priced once, never repeated per day. */
export interface PlannerLodging {
  entityId: string;
  title: string;
  address: string;
  city: string;
  lat: number | null;
  lng: number | null;
  imageUrl: string | null;
  rating: number | null;
  slug: string;
  nights: number;
  rooms: number;
  checkInDate: string;
  checkOutDate: string;
  pricePerNightMinor: number;
  totalMinor: number;
  costSource: 'VND_CATALOG' | 'UNKNOWN';
  costNote?: string;
  /** VivuGo partner with live inventory: the UI may offer "Đặt phòng". */
  isPartner: boolean;
  canBook: boolean;
  source: ToolProvenance;
}
export interface ItineraryCostBreakdown { accommodationMinor: number; foodMinor: number; activitiesMinor: number; totalMinor: number; }
export interface PlannerDay {
  date: string;
  theme?: string;
  rationale?: string;
  items: PlannerItem[];
  /** Travel back to the lodging after the last stop. */
  returnToLodging?: { minutes: number; meters: number | null } | null;
  weather?: { condition: string; temperatureC: number; precipitationProbability: number; source: ToolProvenance };
}
export interface ItineraryPlan {
  version: 1;
  request: PlannerRequest;
  lodging?: PlannerLodging | null;
  days: PlannerDay[];
  totalEstimatedCostMinor: number;
  costBreakdown: ItineraryCostBreakdown;
  warnings: string[];
  generatedAt: string;
}
