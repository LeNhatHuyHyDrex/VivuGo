import type { AxiosResponse } from "axios";
import instance from "../utils/AxiosCustomize";
import type { BackendResponse } from "../types/backend";

export interface HighlightItem {
  id: number;
  name: string;
  location: string;
  rating: number;
  reviewCount: number;
  imageUrl: string;
  description: string;
  type: string;
  category: string;
  averagePrice: number;
  provinceId: number;
  status?: string;
  latitude?: number;
  longitude?: number;
  distance?: string;
  previewVideo?: string;
  isHot?: boolean;
  uniqueId?: string;
  isService?: boolean;
}

export interface PaginatedData<T> {
  content: T[];
  page: { size: number; number: number; totalElements: number; totalPages: number };
}

interface CatalogItem {
  id?: string | number;
  slug?: string;
  name?: string;
  type?: string;
  description?: string;
  location?: { lat?: number; lng?: number; city?: string; addressLine?: string } | null;
  media?: Array<{ url?: string }> | null;
  rating?: { avg?: number; count?: number } | null;
  reviewSummary?: { avg?: number; count?: number } | null;
  pricing?: { priceFrom?: number } | null;
  bookability?: string;
  accommodationType?: string;
}

interface BackendItem {
  id: number | string;
  name?: string;
  provinceId?: number;
  rating?: number;
  reviewCount?: number;
  imageUrl?: string;
  description?: string;
  addressDetailed?: string;
  category?: string;
  cuisine?: string;
  type?: string;
  distance?: string | number;
  previewVideo?: string;
  averagePrice?: number;
  status?: string;
  latitude?: number;
  longitude?: number;
  location?: string;
  coordinates?: { lat: number; lng: number };
}

const PLACEHOLDER = "https://placehold.co/600x400?text=Hình+ảnh+đang+cập+nhật";
const provinceCity: Record<string, string> = { "1": "Huế", "2": "Đà Nẵng", "3": "Quảng Nam" };

function stableNumericId(value: string | number | undefined, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const text = String(value ?? fallback);
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) hash = (hash * 31 + text.charCodeAt(index)) | 0;
  return Math.abs(hash) || fallback;
}

function catalogType(type?: string): "pin" | "food" | "bed" {
  if (type === "ACCOMMODATION") return "bed";
  if (type === "RESTAURANT") return "food";
  return "pin";
}

function mapCatalogItem(item: CatalogItem, typeOverride?: "pin" | "food", index = 0): HighlightItem {
  const location = item.location ?? {};
  const type = typeOverride ?? catalogType(item.type);
  const id = stableNumericId(item.id ?? item.slug, index + 1);
  return {
    id,
    uniqueId: `${item.type ?? type}-${item.id ?? item.slug ?? id}`,
    name: item.name ?? "Địa điểm đang cập nhật",
    location: location.addressLine || location.city || "Đang cập nhật",
    rating: item.rating?.avg ?? item.reviewSummary?.avg ?? 0,
    reviewCount: item.rating?.count ?? item.reviewSummary?.count ?? 0,
    imageUrl: item.media?.find((media) => typeof media?.url === "string")?.url ?? PLACEHOLDER,
    description: item.description ?? "Thông tin địa điểm đang được cập nhật.",
    type,
    category: item.accommodationType ?? (type === "food" ? "Nhà hàng" : "Địa điểm"),
    averagePrice: item.pricing?.priceFrom ?? 0,
    provinceId: 0,
    status: "ACTIVE",
    latitude: location.lat,
    longitude: location.lng,
  };
}

function mapLegacyItem(item: BackendItem, type: "pin" | "food", index: number): HighlightItem {
  const location = item.coordinates ?? {};
  return {
    id: stableNumericId(item.id, index + 1),
    uniqueId: `${type}-${item.id}`,
    name: item.name ?? "Địa điểm đang cập nhật",
    location: item.addressDetailed || item.location || "Đang cập nhật",
    rating: item.rating ?? 0,
    reviewCount: item.reviewCount ?? 0,
    imageUrl: item.imageUrl ?? PLACEHOLDER,
    description: item.description ?? "Thông tin địa điểm đang được cập nhật.",
    type,
    category: item.category ?? item.cuisine ?? item.type ?? "Địa điểm",
    averagePrice: item.averagePrice ?? 0,
    provinceId: item.provinceId ?? 0,
    status: item.status ?? "ACTIVE",
    latitude: location.lat ?? item.latitude,
    longitude: location.lng ?? item.longitude,
    distance: item.distance?.toString(),
    previewVideo: item.previewVideo,
  };
}

function catalogParams(size: number, provinceId?: number | string, query?: string, type?: string) {
  const params = new URLSearchParams({ limit: String(size) });
  if (type) params.set("type", type);
  if (query?.trim()) params.set("q", query.trim());
  const city = provinceId !== undefined && provinceId !== "all" ? provinceCity[String(provinceId)] : undefined;
  if (city) params.set("city", city);
  return params;
}

function catalogItems(response: AxiosResponse<BackendResponse<CatalogItem[]>>): CatalogItem[] {
  return Array.isArray(response.data?.data) ? response.data.data : [];
}

function asResponse<T>(data: T): AxiosResponse<BackendResponse<T>> {
  return { data: { status: 200, message: "OK", data }, status: 200, statusText: "OK", headers: {}, config: {} as any };
}

function asPage(items: HighlightItem[], page: number, size: number): PaginatedData<HighlightItem> {
  return { content: items, page: { size, number: page, totalElements: items.length, totalPages: Math.ceil(items.length / size) } };
}

export const getAttractions = async (page = 0, size = 10, provinceId?: number | string): Promise<AxiosResponse<BackendResponse<PaginatedData<HighlightItem>>>> => {
  const response = await instance.get<BackendResponse<CatalogItem[]>>(`/catalog/items?${catalogParams(size, provinceId, undefined, "PLACE")}`);
  const items = catalogItems(response).map((item, index) => mapCatalogItem(item, "pin", index));
  return asResponse(asPage(items, page, size));
};

export const getHighlightLocations = async (size = 10, provinceId?: number | string): Promise<AxiosResponse<BackendResponse<HighlightItem[]>>> => {
  try {
    const response = await instance.get<BackendResponse<CatalogItem[]>>(`/catalog/items?${catalogParams(size, provinceId, undefined, "PLACE")}`);
    return asResponse(catalogItems(response).map((item, index) => mapCatalogItem(item, "pin", index)));
  } catch {
    return asResponse([]);
  }
};

export const getHighlightRestaurants = async (size = 10, provinceId?: number | string): Promise<AxiosResponse<BackendResponse<HighlightItem[]>>> => {
  try {
    const response = await instance.get<BackendResponse<CatalogItem[]>>(`/catalog/items?${catalogParams(size, provinceId, undefined, "RESTAURANT")}`);
    return asResponse(catalogItems(response).map((item, index) => mapCatalogItem(item, "food", index)));
  } catch {
    return asResponse([]);
  }
};

export const getFeaturedAttractions = async (limit = 5): Promise<AxiosResponse<BackendResponse<HighlightItem[]>>> => getHighlightLocations(limit);

export const getHighlightAttractionsByKeyword = async (keyword: string, page = 0, size = 10): Promise<AxiosResponse<BackendResponse<PaginatedData<HighlightItem>>>> => {
  try {
    const response = await instance.get<BackendResponse<CatalogItem[]>>(`/catalog/items?${catalogParams(size, undefined, keyword, "PLACE")}`);
    return asResponse(asPage(catalogItems(response).map((item, index) => mapCatalogItem(item, "pin", index + page * size)), page, size));
  } catch {
    return asResponse(asPage([], page, size));
  }
};

export const getHighlightRestaurantsByKeyword = async (keyword: string, page = 0, size = 10): Promise<AxiosResponse<BackendResponse<PaginatedData<HighlightItem>>>> => {
  try {
    const response = await instance.get<BackendResponse<CatalogItem[]>>(`/catalog/items?${catalogParams(size, undefined, keyword, "RESTAURANT")}`);
    return asResponse(asPage(catalogItems(response).map((item, index) => mapCatalogItem(item, "food", index + page * size)), page, size));
  } catch {
    return asResponse(asPage([], page, size));
  }
};

export const getHighlightRestaurantsLegacy = async (items: BackendItem[]): Promise<HighlightItem[]> => items.map((item, index) => mapLegacyItem(item, "food", index));