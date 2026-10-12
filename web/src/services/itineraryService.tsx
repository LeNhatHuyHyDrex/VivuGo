import instance from "../utils/AxiosCustomize";
import type { AxiosResponse } from "axios";
import type { BackendResponse } from "../types/backend";
import axios from "axios";
import type { PageInfo } from "./adminService";
import { dateOfDay, tripToState, totalTripCost } from "../pages/ItineraryDetail/itineraryModel";
import type { buildTripPayload } from "../pages/ItineraryDetail/itineraryModel";

export interface CostBreakdown {
  accommodation: number;
  food: number;
  activities: number;
  services: number;
  total: number;
}

export interface ItineraryActivity {
  time: string;
  location: string;
  note: string;
  lat?: number;
  lng?: number;
}

export interface DayItinerary {
  day: number;
  date: string;
  theme: string;
  activities: ItineraryActivity[];
}

export interface ItineraryType {
  id: string | number;
  itineraryId?: string;
  trip_name: string;
  img: string; 
  price: number;
  maxPeople: number;
  location: string;
  duration: string;
  rating: number;
  category: string;
  type?: string; 
  previewVideo?: string; 
  itinerary: DayItinerary[];
  itineraryDays?: GeneratedDay[]; // Compatibility with GeneratedItinerary
  status?: 'DRAFT' | 'PUBLISHED';
  provinceName?: string;
  totalDistance?: number;
  totalEstimatedCost?: number;
  province?: string;
  startDate?: string;
  reasonRecommended?: string;
  costBreakdown?: Record<string, number> | null;
  title?: string;
  budget?: string;
  provinceId?: number;
}

// --- New AI Planner Interfaces ---
export interface SelectedLocation {
  id: number;
  type: string;
  name: string;
}

export interface GenerateItineraryRequest {
  /** Localgo-compatible input retained at the UI boundary. */
  userId?: number;
  provinceId?: number;
  destination?: string;
  days: number;
  budget: number;
  interests: string[];
  startDate: string;
  numberOfPeople: number;
  selectedLocations?: SelectedLocation[];
}

export interface GeneratedActivity {
  order: number;
  startTime: number[] | string;
  endTime: number[] | string;
  durationMinutes: number;
  type: string;
  entityId: number; // Đổi từ id/entityId để khớp BE
  name: string;
  description: string | null;
  address: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
  rating: number | null;
  estimatedCost: number;
  imageUrl: string | null;
  gallery: string[]; // Mảng chuỗi ảnh
  tips: string[];    // Mảng chuỗi tips
  reviewCount?: number;
  costBreakdown?: CostBreakdown | null;
}


export interface GeneratedDay {
  dayNumber: number;
  date: number[] | string;
  theme: string;
  activities: GeneratedActivity[];
}

export interface GeneratedHotel {
  hotelId: number;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  checkInDay: number;
  checkOutDay: number;
  nights: number;
  pricePerNight: number;
  totalPrice: number;
  rating: number;
  imageUrl: string;
}

export interface GeneratedItinerary {
  id: number;
  itineraryId: string;
  userId: number;
  title: string;
  provinceId: number;
  provinceName: string;
  days: number;
  budget: string;
  interests: string[];
  totalEstimatedCost: number;
  totalDistance: number;
  averageRating: number | null;
  reasonRecommended: string;
  startDate: number[] | string;
  itineraryDays: GeneratedDay[];
  hotels: GeneratedHotel[];
  imageUrl?: string;
  img?: string;
  costBreakdown: CostBreakdown | Record<string, number> | null;
  status?: 'DRAFT' | 'PUBLISHED';

  itinerary?: DayItinerary[]; // For compatibility with legacy ItineraryType
  location?: string; // For AI suggestions
  province?: string;
}

export interface NearbyService {
  id: number;
  attractionId: number | null;
  hotelId: number | null;
  restaurantId: number | null;
  provinceId?: number | null;
  serviceType: string;
  serviceName: string;
  description: string;
  address: string;
  location?: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  phoneNumber: string;
  openingHours: string;
  rating: number;
  reviewCount: number;
  imageUrl: string;
  priceLevel: string;
  status: string;
}

export interface SampleItineraryFilter {
  provinceId?: number;
  minBudget?: number;
  maxBudget?: number;
  days?: number;
  interests?: string[];
  page?: number;
  size?: number;
}

export interface UpdateItineraryRequest {
  title: string;
  budget: number;
  startDate: string;
  itineraryDays: {
    dayNumber: number;
    theme: string;
    activities: {
      order: number;
      startTime: string;
      endTime: string;
      type: string;
      entityId: number;
      name: string;
      location: string;
      estimatedCost: number;
      note: string;
      rating?: number;
      description?: string;
      imageUrl?: string;
      latitude?: number;
      longitude?: number;
      address?: string;
      tips?: string;
      costBreakdown?: CostBreakdown | null;
    }[];
  }[];

  hotels: {
    hotelId: number;
    checkInDay: number;
    checkOutDay: number;
  }[];
}

export const getSampleItineraries = async (filters?: SampleItineraryFilter): Promise<
  AxiosResponse<BackendResponse<{ content: GeneratedItinerary[]; page: PageInfo }>>
> => {
  // Public, admin-curated list: pinned trips only when any exist, else all approved public trips.
  const res = await instance.get<BackendResponse<{ data: unknown[]; curated: boolean }>>("/sample-trips");
  const trips = ((res.data as any)?.data?.data ?? []) as unknown[];
  const all = trips.map(mapTripToGeneratedItinerary).filter((trip) => {
    if (filters?.days && trip.days !== filters.days) return false;
    return true;
  });
  const size = filters?.size ?? 9;
  const page = filters?.page ?? 0;
  const content = all.slice(page * size, page * size + size);
  return {
    ...res,
    data: {
      ...(res.data as any),
      data: {
        content,
        page: { size, number: page, totalElements: all.length, totalPages: Math.max(1, Math.ceil(all.length / size)) },
      },
    },
  } as AxiosResponse<BackendResponse<{ content: GeneratedItinerary[]; page: PageInfo }>>;
};

export const getSampleItineraryById = async (
  id: string | number
): Promise<AxiosResponse<BackendResponse<ItineraryType>>> => {
  return await getItineraryById(id) as unknown as AxiosResponse<BackendResponse<ItineraryType>>;
};

export const mapTripToGeneratedItinerary = (trip: any): GeneratedItinerary => {
  const state = tripToState(trip);
  const { meta, lodging } = state;
  const itineraryDays: GeneratedDay[] = Array.from({ length: meta.dayCount }, (_, index) => {
    const dayNumber = index + 1;
    return {
      dayNumber,
      date: dateOfDay(meta.startDate, dayNumber),
      theme: meta.dayThemes[dayNumber] || "Hành trình",
      activities: state.points
        .filter((p) => p.day === dayNumber)
        .map((p, order) => ({
          order: order + 1,
          startTime: p.time,
          endTime: p.endTime || p.time,
          durationMinutes: p.durationMinutes || 60,
          type: p.type === "hotel" ? "hotel" : p.type === "restaurant" ? "restaurant" : "attraction",
          entityId: Number(p.entityId) || 0,
          name: p.name,
          description: p.note || null,
          address: p.address || "",
          location: p.address || "",
          latitude: p.lat || null,
          longitude: p.lng || null,
          rating: p.rating ?? null,
          estimatedCost: p.estimatedCost || 0,
          imageUrl: p.imageUrl || null,
          gallery: [],
          tips: [],
        })),
    };
  });
  const total = totalTripCost(state);
  return {
    id: trip.id,
    itineraryId: String(trip.id),
    userId: 0,
    title: meta.title,
    provinceName: meta.destination,
    provinceId: 0,
    days: meta.dayCount,
    // Planned budget when the user set one, otherwise the estimate itself.
    budget: String(meta.budget || total),
    interests: [],
    totalEstimatedCost: total,
    totalDistance: 0,
    averageRating: null,
    reasonRecommended: "",
    startDate: meta.startDate,
    itineraryDays,
    hotels: lodging
      ? [
          {
            hotelId: 0,
            name: lodging.name,
            address: lodging.address,
            latitude: lodging.lat ?? 0,
            longitude: lodging.lng ?? 0,
            checkInDay: 1,
            checkOutDay: lodging.nights + 1,
            nights: lodging.nights,
            pricePerNight: lodging.pricePerNight,
            totalPrice: lodging.total,
            rating: lodging.rating ?? 0,
            imageUrl: lodging.imageUrl ?? "",
          },
        ]
      : [],
    costBreakdown: null,
    status: meta.status,
    ...(trip.status ? { tripStatus: trip.status } : {}),
  } as GeneratedItinerary;
};

/** Raw saved trip (GET /v1/trips/:id) — the editor maps it itself with tripToState. */
export const getTripById = async (id: string | number): Promise<SavedTrip> => {
  const res = await instance.get<BackendResponse<SavedTrip>>(`/trips/${id}`);
  const trip = (res.data as any)?.data ?? res.data;
  if (!trip || typeof trip !== "object" || !("id" in trip)) throw new Error("Không tìm thấy lịch trình.");
  return trip as SavedTrip;
};

export const getItineraryById = async (
  id: string | number
): Promise<AxiosResponse<BackendResponse<GeneratedItinerary>>> => {
  const res = await instance.get<BackendResponse<any>>(`/trips/${id}`);
  const trip = (res.data as any)?.data ?? res.data;
  if (!trip) throw new Error("Trip not found");
  return {
    ...res,
    data: {
      status: 200,
      message: res.data?.message || "Lấy thông tin chuyến đi thành công",
      data: mapTripToGeneratedItinerary(trip),
    },
  };
};

export const saveTravelPlan = async (planData: Partial<ItineraryType>): Promise<
  AxiosResponse<BackendResponse<ItineraryType>>
> => {
  return await instance.post<BackendResponse<ItineraryType>>("/travel-plans", planData);
};

export type TripItemKind = 'PLACE' | 'RESTAURANT' | 'ACCOMMODATION' | 'ACTIVITY' | 'TRANSPORT' | 'NOTE';

/** Body of POST /v1/trips and PATCH /v1/trips/:id/customize (built by buildTripPayload). */
export type TripPayload = ReturnType<typeof buildTripPayload>;

/** Persisted trip as returned by the backend `GET /v1/trips` (source of truth). */
export interface SavedTrip {
  id: string;
  ownerId: string;
  title: string;
  destination: string;
  status: string;
  visibility: string;
  moderation: string;
  startDate?: string;
  endDate?: string;
  travelers?: number;
  budgetMinor?: number;
  items: any[];
  days?: Array<{ date: string; title?: string }>;
  createdAt: string;
  updatedAt: string;
}

/** Persist the editor state as a real trip (POST /v1/trips). */
export const createTrip = async (
  payload: TripPayload,
): Promise<AxiosResponse<BackendResponse<SavedTrip>>> => {
  return await instance.post<BackendResponse<SavedTrip>>("/trips", payload);
};

/** Mark a freshly saved trip as planned (DRAFT -> PLANNED). Best effort. */
export const markTripPlanned = async (id: string): Promise<void> => {
  try {
    await instance.patch(`/trips/${id}/status`, { status: "PLANNED" });
  } catch {
    // The trip itself is saved; the status flip must never fail the save.
  }
};

export const updateTravelPlan = async (id: string | number, points: ItineraryActivity[]): Promise<
  AxiosResponse<BackendResponse<ItineraryType>>
> => {
  return await instance.put<BackendResponse<ItineraryType>>(`/travel-plans/${id}`, { points });
};

export const getTravelMetrics = async (p1: {lat: number, lng: number}, p2: {lat: number, lng: number}) => {
  // Tọa độ thiếu hoặc Null Island (0,0) không bao giờ là vị trí thật ở VN —
  // ném lỗi để caller hiện "Chưa tính được" thay vì "0.0 km" giả.
  for (const value of [p1.lat, p1.lng, p2.lat, p2.lng]) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error("Missing coordinates for route metrics");
    }
  }
  if (p1.lat === 0 && p1.lng === 0 && p2.lat === 0 && p2.lng === 0) {
    throw new Error("Null Island coordinates are not a real location");
  }

  try {
    const response = await axios.get(
      `https://router.project-osrm.org/route/v1/driving/${p1.lng},${p1.lat};${p2.lng},${p2.lat}?overview=false`,
      { timeout: 5000 }
    );
    
    if (response.data && response.data.routes && response.data.routes.length > 0) {
      const route = response.data.routes[0];
      return {
        distance: (route.distance / 1000).toFixed(1), // km
        duration: Math.round(route.duration / 60)   // minutes
      };
    }
    throw new Error("No route found");
  } catch {
    const R = 6371; 
    const dLat = (p2.lat - p1.lat) * Math.PI / 180;
    const dLon = (p2.lng - p1.lng) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(p1.lat * Math.PI / 180) * Math.cos(p2.lat * Math.PI / 180) *
              Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    const dist = R * c;
    
    return {
      distance: dist.toFixed(1),
      duration: Math.round(dist * 2) 
    };
  }
};

export interface AIPlanRequest {
  destination: string;
  budget: string;
  peopleGroup: string;
  interests: string[];
  travelDate: string;
}

export const getAISuggestedRoute = async (planData: AIPlanRequest): Promise<
  AxiosResponse<BackendResponse<unknown>>
> => {
  return await instance.post<BackendResponse<unknown>>("/travel-plans-ai", planData);
};

/**
 * Lấy danh sách lộ trình cá nhân của người dùng (GET /v1/trips)
 */
export const getUserItineraries = async (
  _userId?: number | string
): Promise<AxiosResponse<BackendResponse<GeneratedItinerary[]>>> => {
  const res = await instance.get<BackendResponse<any[]>>("/trips");
  const rawList = Array.isArray(res.data?.data)
    ? res.data.data
    : Array.isArray(res.data)
    ? (res.data as any)
    : [];
  const mapped = rawList.map(mapTripToGeneratedItinerary);
  return {
    ...res,
    data: {
      status: 200,
      message: res.data?.message || "Lấy danh sách chuyến đi thành công",
      data: mapped,
    },
  };
};

/** Raw saved trips of the signed-in user (GET /v1/trips), archived ones excluded. */
export const getUserTrips = async (): Promise<SavedTrip[]> => {
  const res = await instance.get<BackendResponse<SavedTrip[]>>("/trips");
  const list = Array.isArray((res.data as any)?.data) ? (res.data as any).data : Array.isArray(res.data) ? (res.data as any) : [];
  return (list as SavedTrip[]).filter((trip) => trip.status !== "ARCHIVED");
};

/** "Delete" a trip: the backend keeps history, so it is archived and hidden from lists. */
export const archiveTrip = async (id: string): Promise<void> => {
  await instance.patch(`/trips/${id}/status`, { status: "ARCHIVED" });
};

export const getTravelPlans = async (): Promise<
  AxiosResponse<BackendResponse<ItineraryType[]>>
> => {
  return await instance.get<BackendResponse<ItineraryType[]>>("/travel-plans");
};

/**
 * Lấy lộ trình đường bộ giữa hai điểm (polyline) từ OSRM
 */
export const getRoutePolyline = async (start: {lat: number, lng: number}, end: {lat: number, lng: number}) => {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${start.lng},${start.lat};${end.lng},${end.lat}?overview=full&geometries=geojson`;
    const res = await axios.get(url);
    if (res.data && res.data.routes && res.data.routes.length > 0) {
      return res.data.routes[0].geometry.coordinates.map((coord: [number, number]) => [coord[1], coord[0]]);
    }
    return null;
  } catch (error) {
    console.error("OSRM Routing error:", error);
    return null;
  }
};

/**
 * Gọi AI để tối ưu hóa lộ trình
 */
export const generateItinerary = async (
  data: GenerateItineraryRequest
): Promise<AxiosResponse<BackendResponse<GeneratedItinerary>>> => {
  const start = new Date(`${data.startDate}T00:00:00Z`);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + data.days);
  const destination = data.destination || (data.provinceId ? String(data.provinceId) : "");
  if (!destination.trim()) throw new Error("Destination is required");
  const response = await instance.post<BackendResponse<GeneratedItinerary>>("/ai/planner/generate", {
    destination,
    startDate: data.startDate,
    endDate: end.toISOString().slice(0, 10),
    travelers: data.numberOfPeople,
    budgetMinor: data.budget,
    currency: "VND",
    preferences: data.interests,
    transport: "MOTORBIKE",
  });
  return response;
};

/** Share a saved trip to the community feed (goes through moderation). */
export const publishItinerary = async (
  id: string | number,
  visibility: 'PUBLIC' | 'UNLISTED' = 'PUBLIC',
): Promise<AxiosResponse<BackendResponse<unknown>>> => {
  return await instance.post<BackendResponse<unknown>>(`/trips/${id}/publish`, { visibility });
};

export const customizeTrip = async (
  id: string | number,
  data: Partial<TripPayload>,
): Promise<AxiosResponse<BackendResponse<SavedTrip>>> => {
  return await instance.patch<BackendResponse<SavedTrip>>(`/trips/${id}/customize`, data);
};

export const updateItinerary = async (
  id: string | number,
  data: UpdateItineraryRequest | any
): Promise<AxiosResponse<BackendResponse<GeneratedItinerary>>> => {
  return await instance.patch<BackendResponse<GeneratedItinerary>>(`/trips/${id}/customize`, data);
};

export const getNearbyServiceById = async (
  id: string | number
): Promise<AxiosResponse<BackendResponse<NearbyService>>> => {
  return await instance.get<BackendResponse<NearbyService>>(`/nearby-services/${id}`);
  /* legacy response mapping removed */
  if (false) {
    throw new Error("unreachable");
    const mockService: NearbyService = {
      id: typeof id === 'string' ? parseInt(id, 10) || 101 : id,
      attractionId: null,
      hotelId: null,
      restaurantId: null,
      provinceId: 2,
      serviceType: "RESTAURANT",
      serviceName: "Nhà hàng Đặc sản Miền Trung LocalGo",
      description: "Không gian ẩm thực đậm đà bản sắc Đà Nẵng - Hội An với các món đặc sản tươi ngon phục vụ du khách.",
      address: "120 Bạch Đằng, Hải Châu, Đà Nẵng",
      location: "16.0678, 108.2208",
      latitude: 16.0678,
      longitude: 108.2208,
      distanceKm: 0.5,
      phoneNumber: "0905 123 456",
      openingHours: "07:00 - 22:30",
      rating: 4.8,
      reviewCount: 320,
      imageUrl: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80",
      priceLevel: "MODERATE",
      status: "ACTIVE"
    };

    return {
      data: {
        status: 200,
        message: "Lấy chi tiết dịch vụ mẫu thành công",
        data: mockService,
      },
      status: 200,
      statusText: "OK",
      headers: {},
      config: {} as AxiosResponse<unknown>["config"],
    };
  }
};

/**
 * Lấy thông tin địa danh từ tọa độ (Reverse Geocoding)
 */
export const reverseGeocode = async (lat: number, lng: number) => {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
      {
        headers: {
          'Accept-Language': 'vi',
        },
      }
    );
    const data = await response.json();
    if (!data || !data.display_name) return null;
    
    return {
      name: data.display_name.split(',')[0],
      address: data.display_name,
      lat: parseFloat(data.lat),
      lng: parseFloat(data.lon),
    };
  } catch (error) {
    console.error('Reverse geocoding error:', error);
    return null;
  }
};
/**
 * Lấy lộ trình đường bộ chính xác nối tất cả các điểm trong ngày từ OSRM
 */
export const getDailyRoutePolyline = async (pointsList: {lat: number, lng: number}[]) => {
  if (pointsList.length < 2) return null;
  try {
    const coordsString = pointsList.map(p => `${p.lng},${p.lat}`).join(';');
    const url = `https://router.project-osrm.org/route/v1/driving/${coordsString}?overview=full&geometries=geojson`;
    const res = await axios.get(url);
    if (res.data && res.data.routes && res.data.routes.length > 0) {
      return res.data.routes[0].geometry.coordinates.map((coord: [number, number]) => [coord[1], coord[0]]);
    }
    return null;
  } catch (error) {
    console.error("OSRM Multi-point Routing error:", error);
    return null;
  }
};
export const itineraryService = {
  getSampleItineraries,
  getSampleItineraryById,
  getItineraryById,
  saveTravelPlan,
  updateTravelPlan,
  getAISuggestedRoute,
  getUserItineraries,
  getTravelPlans,
  generateItinerary,
  publishItinerary,
  createTrip,
  customizeTrip,
  markTripPlanned,
  updateItinerary,
  getNearbyServiceById,
  getDailyRoutePolyline
};
