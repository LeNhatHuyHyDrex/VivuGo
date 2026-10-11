import type { ItineraryState, LodgingStay, RoutePoint, TripMeta } from "./types";

/**
 * Single place that converts between the three shapes of an itinerary:
 *   planner plan (POST /v1/ai/planner/generate) ⇄ editor state ⇄ saved trip (/v1/trips).
 *
 * Money is whole VND everywhere (1 minor unit = 1 đồng) — never divide by 100.
 */

const DAY_MS = 86_400_000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const providerLabel = (source?: string): string | undefined =>
  source === "GOOGLE_PLACES" ? "Google Maps" : source === "VIVUGO" ? "VivuGo" : source === "MANUAL_IMPORT" ? "Nhập tay" : undefined;

export const hasRealCoords = (p?: { lat?: number | null; lng?: number | null } | null): p is { lat: number; lng: number } =>
  !!p &&
  typeof p.lat === "number" &&
  typeof p.lng === "number" &&
  Number.isFinite(p.lat) &&
  Number.isFinite(p.lng) &&
  // Null Island is never a real Vietnamese location.
  !(p.lat === 0 && p.lng === 0);

export const toRouteType = (kind: string): RoutePoint["type"] => {
  const k = String(kind || "").toUpperCase();
  if (k === "ACCOMMODATION" || k === "HOTEL") return "hotel";
  if (k === "RESTAURANT") return "restaurant";
  if (k === "ACTIVITY") return "shopping";
  if (k === "NOTE" || k === "TRANSPORT") return "other";
  return "attraction";
};

export const toKind = (t: RoutePoint["type"]): "PLACE" | "RESTAURANT" | "ACCOMMODATION" | "ACTIVITY" | "NOTE" =>
  t === "hotel" ? "ACCOMMODATION" : t === "restaurant" ? "RESTAURANT" : t === "shopping" ? "ACTIVITY" : t === "other" ? "NOTE" : "PLACE";

export const dateOfDay = (startDate: string, day: number): string => {
  const base = new Date(`${startDate}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + Math.max(day - 1, 0));
  return base.toISOString().slice(0, 10);
};

export const dayNumberOf = (date: string, startDate: string): number => {
  if (!DATE_RE.test(date) || !DATE_RE.test(startDate)) return 1;
  const diff = Math.round(
    (new Date(`${date}T00:00:00Z`).getTime() - new Date(`${startDate}T00:00:00Z`).getTime()) / DAY_MS,
  );
  return Math.max(diff, 0) + 1;
};

const todayIso = () => new Date().toISOString().slice(0, 10);
const finiteOr = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

/** Straight-line distance in metres. */
export const distanceMeters = (
  a?: { lat?: number | null; lng?: number | null } | null,
  b?: { lat?: number | null; lng?: number | null } | null,
): number | null => {
  if (!hasRealCoords(a) || !hasRealCoords(b)) return null;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * 6_371_000 * Math.asin(Math.sqrt(h)));
};

/** Road estimate used for "from/back to lodging" legs (same formula as the backend planner). */
export const estimateLeg = (
  a?: { lat?: number | null; lng?: number | null } | null,
  b?: { lat?: number | null; lng?: number | null } | null,
): { meters: number; minutes: number } | null => {
  const meters = distanceMeters(a, b);
  if (meters === null) return null;
  const roadKm = (meters / 1000) * 1.3;
  return { meters, minutes: Math.max(5, Math.min(120, Math.ceil((roadKm / 25) * 60) + 5)) };
};

export const formatVnd = (value: number): string => `${Math.round(value).toLocaleString("vi-VN")}đ`;

// ─── Planner plan → editor state ───

export function planToState(plan: any): ItineraryState {
  const startDate: string = DATE_RE.test(plan?.request?.startDate) ? plan.request.startDate : plan?.days?.[0]?.date || todayIso();
  const destination: string = plan?.request?.destination || "";
  const days: any[] = Array.isArray(plan?.days) ? plan.days : [];
  const points: RoutePoint[] = [];
  const dayThemes: Record<number, string> = {};
  const dayWhy: Record<number, string> = {};
  const dayWeather: Record<number, { temp: number; rain: number }> = {};
  days.forEach((day, dayIndex) => {
    const dayNumber = dayIndex + 1;
    if (typeof day?.theme === "string" && day.theme) dayThemes[dayNumber] = day.theme;
    if (typeof day?.rationale === "string" && day.rationale) dayWhy[dayNumber] = day.rationale;
    if (typeof day?.weather?.temperatureC === "number") {
      dayWeather[dayNumber] = { temp: Math.round(day.weather.temperatureC), rain: Number(day.weather.precipitationProbability) || 0 };
    }
    (Array.isArray(day?.items) ? day.items : []).forEach((item: any, index: number) => {
      const known = item.costSource === "VND_CATALOG";
      points.push({
        id: `ai-${dayNumber}-${index}`,
        entityId: item.entityId,
        name: item.title || "Điểm đến",
        lat: finiteOr(item.lat, 0),
        lng: finiteOr(item.lng, 0),
        time: item.startTime || "09:00",
        endTime: item.endTime || undefined,
        durationMinutes: item.durationMinutes,
        type: toRouteType(item.type),
        day: dayNumber,
        description: "",
        address: item.address || "",
        city: item.city || destination || undefined,
        imageUrl: typeof item.imageUrl === "string" ? item.imageUrl : "",
        rating: typeof item.rating === "number" ? item.rating : undefined,
        estimatedCost: known ? Math.trunc(Number(item.estimatedCostMinor) || 0) : 0,
        unitCost: typeof item.unitCostMinor === "number" ? item.unitCostMinor : undefined,
        quantity: typeof item.quantity === "number" ? item.quantity : undefined,
        costSource: known ? "VND_CATALOG" : "UNKNOWN",
        costNote: known ? undefined : item.costNote || "Chưa có giá",
        note: typeof item.rationale === "string" ? item.rationale : undefined,
        travelMinutes: typeof item.travelMinutesFromPrevious === "number" ? item.travelMinutesFromPrevious : undefined,
        travelMeters: typeof item.distanceMetersFromPrevious === "number" ? item.distanceMetersFromPrevious : undefined,
        slug: item.slug || undefined,
        hours: item.hours || undefined,
        openStatus: item.openStatus === 'OPEN' || item.openStatus === 'CLOSED' ? item.openStatus : undefined,
        provider: providerLabel(item.source?.source),
        galleryImages: [],
        tips: [],
      });
    });
  });

  const l = plan?.lodging;
  const lodging: LodgingStay | null = l
    ? {
        entityId: l.entityId,
        slug: l.slug || undefined,
        name: l.title,
        address: l.address || "",
        city: l.city || destination || undefined,
        lat: typeof l.lat === "number" ? l.lat : undefined,
        lng: typeof l.lng === "number" ? l.lng : undefined,
        imageUrl: typeof l.imageUrl === "string" ? l.imageUrl : undefined,
        rating: typeof l.rating === "number" ? l.rating : undefined,
        nights: l.nights,
        rooms: l.rooms,
        checkInDate: l.checkInDate,
        checkOutDate: l.checkOutDate,
        pricePerNight: Math.trunc(Number(l.pricePerNightMinor) || 0),
        total: Math.trunc(Number(l.totalMinor) || 0),
        costSource: l.costSource === "VND_CATALOG" ? "VND_CATALOG" : "UNKNOWN",
        costNote: l.costSource === "VND_CATALOG" ? undefined : l.costNote || "Chưa có giá",
        isPartner: l.isPartner === true,
        canBook: l.canBook === true,
      }
    : null;

  const meta: TripMeta = {
    title: `Lộ trình ${destination}`.trim() || "Lộ trình AI",
    destination,
    startDate,
    dayCount: days.length || 1,
    travelers: Number(plan?.request?.travelers) || 1,
    budget: Number(plan?.request?.budgetMinor) || 0,
    status: "DRAFT",
    reason: "Lịch trình do AI gợi ý từ dữ liệu địa điểm thật.",
    dayThemes,
    dayWhy,
    dayWeather,
    warnings: Array.isArray(plan?.warnings) ? plan.warnings : [],
  };
  return { points, lodging, meta };
}

// ─── Saved trip → editor state ───

export function tripToState(trip: any): ItineraryState {
  const rawItems: any[] = Array.isArray(trip?.items) ? trip.items : [];
  const dayMeta: any[] = Array.isArray(trip?.days) ? trip.days : [];
  const dates = [
    ...new Set<string>([
      ...dayMeta.map((d) => d.date).filter((d: string) => DATE_RE.test(d)),
      ...rawItems.map((i) => i.date).filter((d: string) => DATE_RE.test(d)),
    ]),
  ].sort();
  const startDate: string =
    (DATE_RE.test(trip?.startDate) ? trip.startDate : dates[0]) ||
    (trip?.createdAt ? String(trip.createdAt).slice(0, 10) : todayIso());
  const endDate: string = (DATE_RE.test(trip?.endDate) ? trip.endDate : dates.at(-1)) || startDate;
  const spanDays = Math.max(dayNumberOf(endDate, startDate), dates.length, 1);

  const dayThemes: Record<number, string> = {};
  const dayWhy: Record<number, string> = {};
  for (const d of dayMeta) {
    if (!DATE_RE.test(d?.date)) continue;
    const n = dayNumberOf(d.date, startDate);
    if (d.title) dayThemes[n] = d.title;
    if (d.note) dayWhy[n] = d.note;
  }

  const stayItems = rawItems.filter((i) => String(i.kind).toUpperCase() === "ACCOMMODATION");
  const points: RoutePoint[] = rawItems
    .filter((i) => String(i.kind).toUpperCase() !== "ACCOMMODATION")
    .map((item) => {
      const lat = typeof item.latitude === "number" ? item.latitude : 0;
      const lng = typeof item.longitude === "number" ? item.longitude : 0;
      const cost = Math.trunc(Number(item.estimatedCostMinor) || 0);
      return {
        id: item.id,
        entityId: item.entityId,
        name: item.title,
        lat,
        lng,
        time: item.startTime || "09:00",
        endTime: item.endTime || undefined,
        durationMinutes: item.durationMinutes,
        type: toRouteType(item.kind),
        day: dayNumberOf(item.date, startDate),
        description: "",
        address: item.address || "",
        city: item.city || trip?.destination || undefined,
        imageUrl: item.imageUrl || "",
        rating: typeof item.rating === "number" ? item.rating : undefined,
        estimatedCost: cost,
        unitCost: typeof item.unitCostMinor === "number" ? item.unitCostMinor : undefined,
        quantity: typeof item.quantity === "number" ? item.quantity : undefined,
        costSource: item.costSource === "VND_CATALOG" || item.costSource === "MANUAL" ? item.costSource : "UNKNOWN",
        costNote: cost > 0 ? undefined : "Chưa có giá",
        note: item.note || item.rationale || undefined,
        travelMinutes: item.travelMinutesFromPrevious,
        travelMeters: item.distanceMetersFromPrevious,
        slug: item.slug || undefined,
        hours: item.hours || undefined,
        openStatus: item.openStatus === 'OPEN' || item.openStatus === 'CLOSED' ? item.openStatus : undefined,
        provider: item.provider || undefined,
        galleryImages: [],
        tips: [],
      } as RoutePoint;
    })
    .sort((a, b) => a.day - b.day || a.time.localeCompare(b.time));

  let lodging: LodgingStay | null = null;
  const first = stayItems[0];
  if (first) {
    const info = first.lodging;
    // Legacy trips repeated the hotel once per day: fold them back into ONE stay.
    const legacyTotal = stayItems.reduce((sum, i) => sum + (Number(i.estimatedCostMinor) || 0), 0);
    const nights = Math.max(1, Number(info?.nights) || (stayItems.length > 1 ? stayItems.length : spanDays - 1) || 1);
    const rooms = Math.max(1, Number(info?.rooms) || 1);
    const total = Math.trunc(info ? Number(first.estimatedCostMinor) || 0 : legacyTotal);
    lodging = {
      entityId: first.entityId,
      slug: info?.slug || first.slug || undefined,
      name: first.title,
      address: first.address || "",
      city: first.city || trip?.destination || undefined,
      lat: typeof first.latitude === "number" ? first.latitude : undefined,
      lng: typeof first.longitude === "number" ? first.longitude : undefined,
      imageUrl: first.imageUrl || undefined,
      rating: typeof first.rating === "number" ? first.rating : undefined,
      nights,
      rooms,
      checkInDate: info?.checkInDate || first.date || startDate,
      checkOutDate: info?.checkOutDate || dateOfDay(startDate, spanDays),
      pricePerNight: Math.trunc(Number(info?.pricePerNightMinor) || (nights > 0 ? total / (nights * rooms) : 0)),
      total,
      costSource: first.costSource === "VND_CATALOG" || first.costSource === "MANUAL" ? first.costSource : "UNKNOWN",
      costNote: total > 0 ? undefined : "Chưa có giá",
      isPartner: info?.isPartner === true,
      canBook: info?.canBook === true,
    };
  }

  const meta: TripMeta = {
    title: trip?.title || "Lộ trình",
    destination: trip?.destination || "",
    startDate,
    dayCount: spanDays,
    travelers: Number(trip?.travelers) || 1,
    budget: Number(trip?.budgetMinor) || 0,
    status: trip?.visibility && trip.visibility !== "PRIVATE" ? "PUBLISHED" : "DRAFT",
    dayThemes,
    dayWhy,
    dayWeather: {},
    warnings: [],
  };
  return { points, lodging, meta };
}

// ─── Editor state → API payload ───

export function buildTripPayload(state: ItineraryState) {
  const { points, lodging, meta } = state;
  const itemFromPoint = (p: RoutePoint, index: number, source: "AI_GENERATED" | "USER_EDITED") => ({
    id: typeof p.id === "string" && p.id ? p.id : `point-${index}`,
    kind: toKind(p.type),
    title: p.name,
    date: dateOfDay(meta.startDate, p.day || 1),
    startTime: p.time,
    endTime: p.endTime,
    durationMinutes: p.durationMinutes,
    note: typeof p.note === "string" ? p.note : "",
    source,
    estimatedCostMinor: Math.trunc(Number(p.estimatedCost) || 0),
    unitCostMinor: p.unitCost,
    quantity: p.quantity,
    costSource: p.costSource === "VND_CATALOG" ? "VND_CATALOG" : p.costSource === "MANUAL" ? "MANUAL" : "UNKNOWN",
    ...(p.entityId ? { entityId: String(p.entityId) } : {}),
    ...(hasRealCoords(p) ? { latitude: p.lat, longitude: p.lng } : {}),
    address: p.address || undefined,
    city: p.city || undefined,
    rating: p.rating,
    imageUrl: p.imageUrl || undefined,
    slug: p.slug || undefined,
    hours: p.hours || undefined,
    openStatus: p.openStatus,
    provider: p.provider || undefined,
    travelMinutesFromPrevious: p.travelMinutes,
    distanceMetersFromPrevious: p.travelMeters,
  });
  const lodgingItem = lodging
    ? [
        {
          id: `lodging-${lodging.entityId || "stay"}`,
          kind: "ACCOMMODATION" as const,
          title: lodging.name,
          date: lodging.checkInDate,
          startTime: "14:00",
          endTime: "15:00",
          note: "",
          source: "USER_EDITED" as const,
          estimatedCostMinor: lodging.total,
          costSource: lodging.costSource,
          ...(lodging.entityId ? { entityId: String(lodging.entityId) } : {}),
          ...(hasRealCoords(lodging) ? { latitude: lodging.lat, longitude: lodging.lng } : {}),
          address: lodging.address || undefined,
          city: lodging.city || undefined,
          rating: lodging.rating,
          imageUrl: lodging.imageUrl || undefined,
          slug: lodging.slug || undefined,
          lodging: {
            nights: lodging.nights,
            rooms: lodging.rooms,
            checkInDate: lodging.checkInDate,
            checkOutDate: lodging.checkOutDate,
            pricePerNightMinor: lodging.pricePerNight,
            isPartner: lodging.isPartner,
            canBook: lodging.canBook,
            slug: lodging.slug,
          },
        },
      ]
    : [];
  const dayCount = Math.max(meta.dayCount, ...points.map((p) => p.day || 1), 1);
  return {
    title: meta.title,
    destination: meta.destination || "Việt Nam",
    startDate: meta.startDate,
    endDate: dateOfDay(meta.startDate, dayCount),
    travelers: meta.travelers,
    budgetMinor: meta.budget > 0 ? meta.budget : undefined,
    days: Array.from({ length: dayCount }, (_, i) => ({
      date: dateOfDay(meta.startDate, i + 1),
      ...(meta.dayThemes[i + 1] ? { title: meta.dayThemes[i + 1] } : {}),
      ...(meta.dayWhy[i + 1] ? { note: meta.dayWhy[i + 1] } : {}),
    })),
    items: [...lodgingItem, ...points.map((p, index) => itemFromPoint(p, index, "USER_EDITED"))],
  };
}

// ─── Costs ───

export const activityCost = (points: RoutePoint[]): number =>
  points.reduce((sum, p) => sum + (Number(p.estimatedCost) || 0), 0);

export const dayActivityCost = (points: RoutePoint[], day: number): number =>
  activityCost(points.filter((p) => Number(p.day || 1) === Number(day)));

export const totalTripCost = (state: Pick<ItineraryState, "points" | "lodging">): number =>
  activityCost(state.points) + (state.lodging?.total ?? 0);

export const costBuckets = (state: Pick<ItineraryState, "points" | "lodging">) => {
  let food = 0;
  let activities = 0;
  for (const p of state.points) {
    const cost = Number(p.estimatedCost) || 0;
    if (p.type === "restaurant") food += cost;
    else activities += cost;
  }
  return { lodging: state.lodging?.total ?? 0, food, activities };
};

// ─── Day re-scheduling (client side, mirrors the backend scheduler) ───

const toMinutes = (time: string): number => {
  const [h, m] = String(time).split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : 9 * 60;
};
const toClock = (minutes: number): string => {
  const clamped = Math.max(0, Math.min(Math.round(minutes), 23 * 60 + 59));
  return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
};

/** Shift later stops forward when an edit makes them overlap; never reorders, never snaps meals. */
export function resolveOverlaps(points: RoutePoint[]): RoutePoint[] {
  const byDay = new Map<number, RoutePoint[]>();
  for (const p of points) byDay.set(p.day || 1, [...(byDay.get(p.day || 1) ?? []), p]);
  const out: RoutePoint[] = [];
  [...byDay.keys()]
    .sort((a, b) => a - b)
    .forEach((day) => {
      const sorted = [...(byDay.get(day) ?? [])].sort((a, b) => a.time.localeCompare(b.time));
      let lastEnd = -1;
      for (const p of sorted) {
        let start = toMinutes(p.time);
        const duration = p.durationMinutes || (p.endTime ? Math.max(toMinutes(p.endTime) - start, 15) : p.type === "restaurant" ? 75 : 105);
        if (lastEnd !== -1 && start < lastEnd) start = lastEnd + 10;
        const end = start + duration;
        out.push({ ...p, time: toClock(start), endTime: toClock(end), durationMinutes: duration });
        lastEnd = end;
      }
    });
  return out;
}

/**
 * Smart re-plan of ONE day: morning sights (nearest first from the lodging) -> lunch ->
 * afternoon sights -> dinner, realistic travel between stops, meals in meal windows.
 */
export function optimizeDay(
  all: RoutePoint[],
  day: number,
  lodging: { lat?: number; lng?: number } | null,
  isFirstDay: boolean,
): RoutePoint[] {
  const dayPoints = all.filter((p) => (p.day || 1) === day);
  const others = all.filter((p) => (p.day || 1) !== day);
  if (dayPoints.length < 2) return all;

  const meals = dayPoints.filter((p) => p.type === "restaurant").sort((a, b) => a.time.localeCompare(b.time));
  const sights = dayPoints.filter((p) => p.type !== "restaurant");
  const lunch = meals[0];
  const dinner = meals.length > 1 ? meals[meals.length - 1] : undefined;
  const extraMeals = meals.slice(1, -1);

  const nearest = (from: { lat?: number | null; lng?: number | null } | null, pool: RoutePoint[]): RoutePoint[] => {
    const remaining = [...pool];
    const ordered: RoutePoint[] = [];
    let cursor = from;
    while (remaining.length > 0) {
      let best = 0;
      let bestD = Number.POSITIVE_INFINITY;
      remaining.forEach((c, i) => {
        const d = distanceMeters(cursor, c) ?? 50_000;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      const [next] = remaining.splice(best, 1);
      ordered.push(next);
      cursor = next;
    }
    return ordered;
  };

  const origin = hasRealCoords(lodging) ? lodging : null;
  const orderedSights = nearest(origin, sights);
  const half = Math.ceil(orderedSights.length / 2);
  const morning = orderedSights.slice(0, half);
  const afternoon = nearest(morning.at(-1) ?? origin, orderedSights.slice(half));
  const sequence = [...morning, ...(lunch ? [lunch] : []), ...afternoon, ...extraMeals, ...(dinner ? [dinner] : [])];

  let clock = isFirstDay ? 10 * 60 : 8 * 60 + 30;
  let previous: { lat?: number | null; lng?: number | null } | null = origin;
  const result = sequence.map((p) => {
    const leg = previous ? estimateLeg(previous, p) : null;
    const travel = previous ? leg?.minutes ?? 20 : 0;
    let start = clock + travel;
    if (p.type === "restaurant") start = Math.max(start, p === lunch ? 11 * 60 + 30 : 18 * 60);
    const duration = p.type === "restaurant" ? 75 : p.durationMinutes && p.durationMinutes >= 30 ? p.durationMinutes : 105;
    clock = start + duration;
    previous = p;
    return {
      ...p,
      time: toClock(start),
      endTime: toClock(start + duration),
      durationMinutes: duration,
      travelMinutes: leg ? leg.minutes : p.travelMinutes,
      travelMeters: leg ? leg.meters : p.travelMeters,
    } as RoutePoint;
  });
  return [...others, ...result];
}
