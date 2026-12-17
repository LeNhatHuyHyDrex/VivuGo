import type { AxiosResponse } from "axios";
import { fetchExploreCatalog } from "./exploreCatalogService";
import instance from "../utils/AxiosCustomize";
import { changeFirebasePassword } from "./firebase";
import type { BackendResponse } from "../types/backend";

export interface SavedTrip {
  id: number | string;
  locationId: number | string;
  title: string;
  image: string;
  timeAgo: string;
}

export interface ProfileData {
  id: string;
  email: string | null;
  phone: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  locale: string;
  timezone: string;
  primaryRole: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

/** Fields accepted by PATCH /v1/me. */
export interface UpdateProfileData {
  display_name?: string | null;
  avatar_url?: string | null;
  locale?: string;
  timezone?: string;
}

interface SignedUploadTicket {
  /** Backend VivuGo UUID; never substitute the Firebase UID here. */
  ownerId: string;
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  resourceType: "image" | "video" | "raw";
  uploadUrl: string;
  uploadPreset?: string;
  maxBytes: number;
  allowedFormats: string[];
}

interface CloudinaryUploadResponse {
  public_id: string;
  secure_url: string;
  resource_type?: string;
  format?: string;
  width?: number;
  height?: number;
  bytes?: number;
}

export interface ChangePasswordData {
  old_password: string;
  new_password: string;
  confirm_password: string;
}

export type FavoriteEntityType = "ATTRACTION" | "HOTEL" | "RESTAURANT";

/** Mục yêu thích đã ghép với thông tin catalog thật (backend chỉ lưu entityType + entityId). */
export interface FavoriteItem {
  id: string;
  /** Catalog record id (UUID). */
  locationId: string;
  /** Giá trị gửi cho `/me/favorites`: PLACE | RESTAURANT | ACCOMMODATION. */
  entityType: string;
  slug: string;
  locationType: FavoriteEntityType;
  locationName: string;
  imageUrl: string | null;
  rating: number | null;
  address: string;
  createdAt: string;
}

/** Saved-place reference backed by `GET/POST/DELETE /v1/me/favorites`. */
export interface PlaceFavoriteRef {
  entityType: string;
  entityId: string;
  createdAt?: string;
}

export interface FavoriteResponse {
  content: FavoriteItem[];
  page: {
    size: number;
    number: number;
    totalElements: number;
    totalPages: number;
  };
}

/** Lấy hồ sơ của user hiện tại từ API token-scoped `/v1/me`. */
export const getProfile = async (): Promise<AxiosResponse<BackendResponse<ProfileData>>> => {
  return instance.get<BackendResponse<ProfileData>>("/me");
};

/** Cập nhật đúng các field mà backend profile contract hỗ trợ. */
export const updateProfile = async (
  data: UpdateProfileData,
): Promise<AxiosResponse<BackendResponse<ProfileData>>> => {
  return instance.patch<BackendResponse<ProfileData>>("/me", data);
};

/**
 * Sign → upload trực tiếp Cloudinary → confirm metadata với backend → update profile.
 * Backend vẫn là authority; không cập nhật profile nếu bước confirm thất bại.
 */
export const uploadImage = async (file: File): Promise<string> => {
  const sign = await instance.post<BackendResponse<SignedUploadTicket>>("/media/sign", {
    owner_type: "AVATAR",
    resource_type: "image",
  });
  const ticket = sign.data.data;
  if (!ticket?.ownerId) {
    throw new Error("Backend chưa cấp mã chủ sở hữu ảnh đại diện.");
  }
  if (file.size > ticket.maxBytes) {
    throw new Error("Kích thước ảnh vượt quá giới hạn cho phép.");
  }

  const uploadBody = new FormData();
  uploadBody.append("file", file);
  uploadBody.append("api_key", ticket.apiKey);
  uploadBody.append("timestamp", String(ticket.timestamp));
  uploadBody.append("signature", ticket.signature);
  uploadBody.append("folder", ticket.folder);
  if (ticket.uploadPreset) uploadBody.append("upload_preset", ticket.uploadPreset);

  const uploaded = await fetch(ticket.uploadUrl, { method: "POST", body: uploadBody });
  if (!uploaded.ok) throw new Error("Cloudinary không thể nhận ảnh đại diện.");
  const metadata = (await uploaded.json()) as CloudinaryUploadResponse;
  if (!metadata.public_id || !metadata.secure_url) {
    throw new Error("Cloudinary trả về metadata ảnh không hợp lệ.");
  }

  const confirmed = await instance.post<BackendResponse<{ url: string }>>("/media/confirm", {
    owner_type: "AVATAR",
    owner_id: ticket.ownerId,
    public_id: metadata.public_id,
    secure_url: metadata.secure_url,
    resource_type: metadata.resource_type ?? "image",
    format: metadata.format,
    width: metadata.width,
    height: metadata.height,
    bytes: metadata.bytes,
  });
  const url = confirmed.data.data?.url;
  if (!url) throw new Error("Backend chưa xác nhận ảnh đại diện.");

  await updateProfile({ avatar_url: url });
  return url;
};

/** Firebase là authority cho mật khẩu; backend không nhận mật khẩu plaintext. */
export const changePassword = async (data: ChangePasswordData): Promise<void> => {
  await changeFirebasePassword(data.old_password, data.new_password);
};

/**
 * Favorites are not available in the current backend route surface.
 * Callers should render an empty/unavailable state instead of inventing data.
 */
export const getSavedTrips = async (): Promise<
  AxiosResponse<BackendResponse<SavedTrip[]>>
> => {
  throw new Error("Danh sách yêu thích chưa được backend hỗ trợ.");
};

/**
 * Favorites are intentionally unavailable until the backend exposes the
 * token-scoped `/v1/me/favorites` contract. These explicit failures prevent
 * the public client from pretending that local or legacy data was persisted.
 */
export const addSavedTrip = async (
  _tripData: SavedTrip,
): Promise<AxiosResponse<BackendResponse<SavedTrip>>> => {
  throw new Error("Lưu địa điểm yêu thích chưa được backend hỗ trợ.");
};

export const removeSavedTrip = async (
  _tripId: number | string,
): Promise<AxiosResponse<BackendResponse<object>>> => {
  throw new Error("Xóa địa điểm yêu thích chưa được backend hỗ trợ.");
};

export const getFavorites = async (): Promise<
  AxiosResponse<BackendResponse<PlaceFavoriteRef[]>>
> => {
  return instance.get<BackendResponse<PlaceFavoriteRef[]>>("/me/favorites");
};

export const addFavorite = async (data: {
  entityType: string;
  entityId: string;
}): Promise<AxiosResponse<BackendResponse<PlaceFavoriteRef>>> => {
  return instance.post<BackendResponse<PlaceFavoriteRef>>("/me/favorites", {
    entity_type: data.entityType,
    entity_id: data.entityId,
  });
};

export const removeFavorite = async (
  entityType: string,
  entityId: string,
): Promise<AxiosResponse<BackendResponse<{ deleted: boolean }>>> => {
  return instance.delete<BackendResponse<{ deleted: boolean }>>(
    `/me/favorites/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`,
  );
};

const ENTITY_TO_LEGACY: Record<string, FavoriteEntityType> = {
  PLACE: "ATTRACTION",
  ACCOMMODATION: "HOTEL",
  RESTAURANT: "RESTAURANT",
};

/** Đọc yêu thích thật của người dùng rồi ghép với catalog để hiển thị tên, ảnh, địa chỉ. */
export const loadFavoriteItems = async (): Promise<FavoriteItem[]> => {
  const res = await getFavorites();
  const refs = res.data?.data ?? [];
  if (refs.length === 0) return [];
  const catalog = await fetchExploreCatalog({ limit: 100 });
  const byId = new Map(catalog.map((c) => [c.id, c]));
  const items: FavoriteItem[] = [];
  for (const ref of refs) {
    const c = byId.get(ref.entityId);
    if (!c) continue;
    items.push({
      id: `${ref.entityType}:${ref.entityId}`,
      locationId: ref.entityId,
      entityType: ref.entityType,
      slug: c.slug,
      locationType: ENTITY_TO_LEGACY[ref.entityType] ?? "ATTRACTION",
      locationName: c.name,
      imageUrl: c.imageUrl || null,
      rating: c.rating,
      address: c.location,
      createdAt: ref.createdAt ?? "",
    });
  }
  return items;
};

/** Upload a picture (e.g. a post cover) straight to Cloudinary with a server-signed ticket. */
export const uploadPostImage = async (file: File): Promise<string> => {
  const sign = await instance.post<BackendResponse<SignedUploadTicket>>("/media/sign", {
    owner_type: "UPLOAD",
    resource_type: "image",
  });
  const ticket = sign.data.data;
  if (file.size > ticket.maxBytes) {
    throw new Error(`Ảnh quá lớn, tối đa ${Math.floor(ticket.maxBytes / 1048576)} MB.`);
  }
  const body = new FormData();
  body.append("file", file);
  body.append("api_key", ticket.apiKey);
  body.append("timestamp", String(ticket.timestamp));
  body.append("signature", ticket.signature);
  body.append("folder", ticket.folder);
  if (ticket.uploadPreset) body.append("upload_preset", ticket.uploadPreset);
  const uploaded = await fetch(ticket.uploadUrl, { method: "POST", body });
  const meta = (await uploaded.json()) as CloudinaryUploadResponse;
  if (!uploaded.ok || !meta.secure_url) throw new Error("Không tải được ảnh lên. Vui lòng thử ảnh khác.");
  return meta.secure_url;
};
