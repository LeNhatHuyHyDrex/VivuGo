/** Cloudinary resource families the backend is willing to sign for. */
export type MediaResourceType = 'image' | 'video' | 'raw';

/**
 * Asset owners a client may request a folder for. `CLAIM` is intentionally absent: claim evidence
 * uses the private proxy-upload route (API_CONTRACT §3B), never the public signed direct upload.
 */
export type MediaOwnerType = 'AVATAR' | 'TRIP' | 'REVIEW' | 'PLACE' | 'ACCOMMODATION' | 'RESTAURANT' | 'UPLOAD';

/**
 * Signed direct-upload ticket returned by `POST /v1/media/sign` (API_CONTRACT §3A).
 *
 * The Cloudinary API secret is never part of this payload — only the short-lived signature derived
 * from it. `maxBytes` / `allowedFormats` let the client validate before uploading.
 */
export interface SignedUploadTicket {
  /** Resolved owner id for token-scoped owners such as AVATAR. */
  ownerId?: string;
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  resourceType: MediaResourceType;
  uploadUrl: string;
  uploadPreset?: string;
  maxBytes: number;
  allowedFormats: string[];
}

export interface SignUploadInput {
  ownerType?: MediaOwnerType;
  ownerId?: string;
  resourceType?: MediaResourceType;
  publicId?: string;
}

export interface ConfirmUploadInput {
  ownerType: MediaOwnerType;
  ownerId: string;
  publicId: string;
  secureUrl: string;
  resourceType?: MediaResourceType;
  format?: string;
  width?: number;
  height?: number;
  bytes?: number;
  sortOrder?: number;
}

export interface PublicMediaAsset {
  id: string;
  ownerType: string;
  ownerId: string;
  url: string;
  resourceType: string | null;
  format: string | null;
  width: number | null;
  height: number | null;
  sortOrder: number;
  isCover: boolean;
  moderationState: string;
}

export interface MediaAssetView extends PublicMediaAsset {
  rejectionReason: string | null;
  uploadedBy: string | null;
  uploaderName: string | null;
  createdAt: string;
} 

export interface MediaModerationDecision {
  action: 'APPROVED' | 'REJECTED';
  reason?: string;
} 

export interface MediaOrderInput {
  sortOrder: number;
}
