/**
 * Deterministic itinerary scheduling helpers.
 *
 * The LLM may *propose* which places/restaurants/lodging belong together, but
 * everything that must be physically sensible — clustering, ordering, meal
 * windows, travel time, the daily return to the lodging — is decided here so
 * the plan stays realistic whatever the model returns (D-026: LLM proposes,
 * backend disposes).
 */

export type Transport = 'WALK' | 'MOTORBIKE' | 'CAR' | 'PUBLIC_TRANSIT';

export interface GeoPoint {
  lat: number | null | undefined;
  lng: number | null | undefined;
}

export const toMinutes = (time: string): number => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

export const toClock = (minutes: number): string => {
  const clamped = Math.max(0, Math.min(minutes, 23 * 60 + 59));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
};

const hasCoords = (p?: GeoPoint | null): p is { lat: number; lng: number } =>
  !!p &&
  typeof p.lat === 'number' &&
  typeof p.lng === 'number' &&
  Number.isFinite(p.lat) &&
  Number.isFinite(p.lng) &&
  // Null Island is never a real Vietnamese location.
  !(p.lat === 0 && p.lng === 0);

/** Great-circle distance in metres, or null when either point lacks real coordinates. */
export function distanceMeters(a?: GeoPoint | null, b?: GeoPoint | null): number | null {
  if (!hasCoords(a) || !hasCoords(b)) return null;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * 6_371_000 * Math.asin(Math.sqrt(h)));
}

/** Road travel minutes from straight-line metres (1.3x road factor + 5 min buffer). */
export function travelMinutes(meters: number | null, transport: Transport): number {
  if (meters === null) return 20;
  const roadKm = (meters / 1000) * 1.3;
  // Walking beyond ~2 km is unrealistic for a sightseeing day: assume a ride.
  const speed =
    transport === 'WALK' && roadKm <= 2
      ? 4.5
      : transport === 'PUBLIC_TRANSIT'
        ? 18
        : 25;
  return Math.max(5, Math.min(120, Math.ceil((roadKm / speed) * 60) + 5));
}

export interface SchedulableItem<T> {
  entity: T;
  kind: 'PLACE' | 'RESTAURANT';
  point: GeoPoint;
}

export interface ScheduledEntry<T> {
  entity: T;
  kind: 'PLACE' | 'RESTAURANT';
  startTime: string;
  endTime: string;
  durationMinutes: number;
  travelMinutesFromPrevious: number | null;
  distanceMetersFromPrevious: number | null;
}

export interface ScheduledDay<T> {
  entries: Array<ScheduledEntry<T>>;
  returnToLodging: { minutes: number; meters: number | null } | null;
  dropped: Array<SchedulableItem<T>>;
}

const PLACE_MINUTES = 105;
const MEAL_MINUTES = 75;
const LUNCH_EARLIEST = 11 * 60 + 30;
const DINNER_EARLIEST = 18 * 60;
const LATEST_ACTIVITY_START = 20 * 60 + 30;

/** Nearest-neighbour ordering starting from `origin`. */
export function orderByProximity<T>(items: Array<SchedulableItem<T>>, origin: GeoPoint | null) {
  const remaining = [...items];
  const ordered: Array<SchedulableItem<T>> = [];
  let cursor: GeoPoint | null = origin;
  while (remaining.length > 0) {
    let best = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    remaining.forEach((candidate, index) => {
      const d = distanceMeters(cursor, candidate.point);
      const score = d === null ? 50_000 : d;
      if (score < bestDistance) {
        bestDistance = score;
        best = index;
      }
    });
    const [next] = remaining.splice(best, 1);
    ordered.push(next);
    cursor = next.point;
  }
  return ordered;
}

/**
 * Build one realistic day: morning sights -> lunch -> afternoon sights -> dinner,
 * starting from and returning to the lodging. Day 1 starts later (arrive, drop
 * bags at the lodging); meals snap to normal meal windows.
 */
export function scheduleDay<T>(input: {
  places: Array<SchedulableItem<T>>;
  lunch?: SchedulableItem<T> | null;
  dinner?: SchedulableItem<T> | null;
  lodging: GeoPoint | null;
  transport: Transport;
  isFirstDay: boolean;
}): ScheduledDay<T> {
  const { lodging, transport } = input;
  const ordered = orderByProximity(input.places, lodging);
  const morningCount = Math.ceil(ordered.length / 2);
  const morning = ordered.slice(0, morningCount);
  const afternoon = orderByProximity(ordered.slice(morningCount), morning.at(-1)?.point ?? lodging);

  const sequence: Array<SchedulableItem<T>> = [
    ...morning,
    ...(input.lunch ? [input.lunch] : []),
    ...afternoon,
    ...(input.dinner ? [input.dinner] : []),
  ];

  const entries: Array<ScheduledEntry<T>> = [];
  const dropped: Array<SchedulableItem<T>> = [];
  let clock = input.isFirstDay ? 10 * 60 : 8 * 60 + 30;
  let previous: GeoPoint | null = lodging;
  let hasPrevious = lodging !== null;
  const lunchRef = input.lunch;

  for (const item of sequence) {
    const meters = hasPrevious ? distanceMeters(previous, item.point) : null;
    const travel = hasPrevious ? travelMinutes(meters, transport) : 0;
    let start = clock + travel;
    if (item.kind === 'RESTAURANT') {
      start = Math.max(start, item === lunchRef ? LUNCH_EARLIEST : DINNER_EARLIEST);
    } else if (start >= LATEST_ACTIVITY_START) {
      dropped.push(item);
      continue;
    }
    const duration = item.kind === 'RESTAURANT' ? MEAL_MINUTES : PLACE_MINUTES;
    entries.push({
      entity: item.entity,
      kind: item.kind,
      startTime: toClock(start),
      endTime: toClock(start + duration),
      durationMinutes: duration,
      travelMinutesFromPrevious: hasPrevious ? travel : null,
      distanceMetersFromPrevious: hasPrevious ? meters : null,
    });
    clock = start + duration;
    previous = item.point;
    hasPrevious = true;
  }

  let returnToLodging: ScheduledDay<T>['returnToLodging'] = null;
  if (lodging && entries.length > 0 && previous) {
    const meters = distanceMeters(previous, lodging);
    returnToLodging = { minutes: travelMinutes(meters, transport), meters };
  }
  return { entries, returnToLodging, dropped };
}

export interface AssignInput<T> {
  places: Array<SchedulableItem<T> & { rating: number; indoor?: boolean }>;
  restaurants: Array<SchedulableItem<T> & { rating: number }>;
  days: number;
  lodging: GeoPoint | null;
  /** Optional LLM-proposed sets per day index; invalid/duplicate refs are ignored by the caller. */
  proposed?: Array<{ places: number[]; restaurants: number[] } | undefined>;
  /** Days with a likely rain forecast: they take indoor sights first, dry days keep the outdoor ones. */
  rainyDays?: boolean[];
}

export interface DayAssignment<T> {
  places: Array<SchedulableItem<T>>;
  lunch: SchedulableItem<T> | null;
  dinner: SchedulableItem<T> | null;
}

/** Sights per day: lighter arrival/departure days, fuller middle days. */
export const placesPerDay = (dayIndex: number, days: number): number =>
  days === 1 ? 4 : dayIndex === 0 || dayIndex === days - 1 ? 2 : 3;

/**
 * Cluster the pool into days. Each day is seeded by the best-rated unused place
 * and filled with its nearest unused neighbours so a day stays geographically
 * tight; restaurants are picked near the day's sights. LLM proposals, when
 * present, pre-fill a day before the greedy fill tops it up.
 */
export function assignDays<T>(input: AssignInput<T>): Array<DayAssignment<T>> {
  const usedPlaces = new Set<number>();
  const usedRestaurants = new Set<number>();
  const byRating = (list: typeof input.places) =>
    list.map((_, index) => index).sort((a, b) => list[b].rating - list[a].rating);
  const placeOrder = byRating(input.places);
  const restaurantOrder = byRating(input.restaurants);
  const result: Array<DayAssignment<T>> = new Array(input.days);
  const dayOrder = [
    ...Array.from({ length: input.days }, (_, i) => i).filter((i) => input.rainyDays?.[i]),
    ...Array.from({ length: input.days }, (_, i) => i).filter((i) => !input.rainyDays?.[i]),
  ];

  const nearestUnused = (
    pool: typeof input.places,
    used: Set<number>,
    around: GeoPoint | null,
    order: number[],
    avoid: Set<number> = new Set(),
  ): number | null => {
    let best: number | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const index of order) {
      if (used.has(index) || avoid.has(index)) continue;
      const d = distanceMeters(around, pool[index].point);
      // Rating breaks ties: closer wins, then the earlier (better rated) entry.
      const score = d === null ? 50_000 : d;
      if (score < bestScore) {
        bestScore = score;
        best = index;
      }
    }
    return best;
  };

  for (const day of dayOrder) {
    const target = placesPerDay(day, input.days);
    const preferIndoor = input.rainyDays?.[day] === true;
    const pickPlace = (around: GeoPoint | null): number | null => {
      const preferred = placeOrder.filter((i) => (input.places[i].indoor === true) === preferIndoor);
      return (
        nearestUnused(input.places, usedPlaces, around, preferred) ??
        nearestUnused(input.places, usedPlaces, around, placeOrder)
      );
    };
    const chosen: number[] = [];
    for (const idx of input.proposed?.[day]?.places ?? []) {
      if (chosen.length >= target) break;
      if (idx >= 0 && idx < input.places.length && !usedPlaces.has(idx) && !chosen.includes(idx)) {
        chosen.push(idx);
        usedPlaces.add(idx);
      }
    }
    if (chosen.length === 0) {
      const seed = pickPlace(null);
      if (seed !== null) {
        chosen.push(seed);
        usedPlaces.add(seed);
      }
    }
    while (chosen.length < target) {
      const anchor = input.places[chosen[chosen.length - 1]]?.point ?? input.lodging;
      const next = pickPlace(anchor);
      if (next === null) break;
      chosen.push(next);
      usedPlaces.add(next);
    }

    const dayPlaces = chosen.map((index) => input.places[index]);
    const centre: GeoPoint | null = dayPlaces[0]?.point ?? input.lodging;
    const dayRestaurants: number[] = [];
    for (const idx of input.proposed?.[day]?.restaurants ?? []) {
      if (dayRestaurants.length >= 2) break;
      if (
        idx >= 0 &&
        idx < input.restaurants.length &&
        !usedRestaurants.has(idx) &&
        !dayRestaurants.includes(idx)
      ) {
        dayRestaurants.push(idx);
        usedRestaurants.add(idx);
      }
    }
    while (dayRestaurants.length < 2) {
      const sameDay = new Set(dayRestaurants);
      let next = nearestUnused(input.restaurants, usedRestaurants, centre, restaurantOrder);
      // Pool exhausted: repeat a restaurant on a day that has sights (a lone
      // repeated meal would make a pointless "empty" day).
      if (next === null && dayPlaces.length > 0)
        next = nearestUnused(input.restaurants, new Set(), centre, restaurantOrder, sameDay);
      if (next === null) break;
      dayRestaurants.push(next);
      usedRestaurants.add(next);
    }
    result[day] = {
      places: dayPlaces,
      lunch: dayRestaurants[0] !== undefined ? input.restaurants[dayRestaurants[0]] : null,
      dinner: dayRestaurants[1] !== undefined ? input.restaurants[dayRestaurants[1]] : null,
    };
  }
  return result;
}

export interface LodgingChoice<T> {
  entity: T;
  perNightMinor: number | null;
  rating: number;
  isPartner: boolean;
}

/**
 * Pick ONE stay for the whole trip. The stay budget is ~40% of the total budget;
 * within it prefer VivuGo partners (bookable on the platform), then the best rated, otherwise fall back to the
 * cheapest priced stay, otherwise the best unpriced one (cost then stays UNKNOWN).
 */
export function pickLodging<T>(
  stays: Array<LodgingChoice<T>>,
  nights: number,
  rooms: number,
  budgetMinor: number,
  preferred?: T,
): { choice: LodgingChoice<T> | null; overBudget: boolean } {
  if (stays.length === 0 || nights < 1) return { choice: null, overBudget: false };
  const stayBudget = budgetMinor > 0 ? budgetMinor * 0.4 : Number.POSITIVE_INFINITY;
  const priced = stays.filter((s) => s.perNightMinor !== null);
  const total = (s: LodgingChoice<T>) => (s.perNightMinor ?? 0) * nights * rooms;
  const affordable = priced.filter((s) => total(s) <= stayBudget);
  const rank = (a: LodgingChoice<T>, b: LodgingChoice<T>) =>
    Number(b.isPartner) - Number(a.isPartner) || b.rating - a.rating;
  const hint = preferred ? stays.find((s) => s.entity === preferred) : undefined;
  if (hint && (hint.perNightMinor === null || total(hint) <= stayBudget)) {
    return { choice: hint, overBudget: false };
  }
  if (affordable.length > 0) return { choice: [...affordable].sort(rank)[0], overBudget: false };
  if (priced.length > 0) {
    return { choice: [...priced].sort((a, b) => total(a) - total(b))[0], overBudget: true };
  }
  return { choice: [...stays].sort(rank)[0], overBudget: false };
}
