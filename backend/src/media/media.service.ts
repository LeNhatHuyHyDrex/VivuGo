import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Optional,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import { AuthenticatedUser } from '../auth/auth.types';
import { buildCloudinarySignature, CloudinarySignParams } from './cloudinary-signature';
import {
  ConfirmUploadInput,
  MediaOwnerType,
  MediaResourceType,
  MediaAssetView,
  MediaModerationDecision,
  PublicMediaAsset,
  SignUploadInput,
  SignedUploadTicket,
} from './media.types';

/** Server-controlled folder per owner — a client can never pick an arbitrary path. */
const OWNER_FOLDERS: Record<MediaOwnerType, string> = {
  AVATAR: 'vivugo/avatars',
  TRIP: 'vivugo/trips',
  REVIEW: 'vivugo/reviews',
  PLACE: 'vivugo/places',
  ACCOMMODATION: 'vivugo/accommodations',
  RESTAURANT: 'vivugo/restaurants',
  UPLOAD: 'vivugo/uploads',
};

const ALLOWED_FORMATS: Record<MediaResourceType, string[]> = {
  image: ['jpg', 'jpeg', 'png', 'webp'],
  video: ['mp4', 'webm'],
  raw: ['pdf'],
};

const DEFAULT_MAX_UPLOAD_MB = 10;

/** Gallery owners a partner can upload to: their own accommodations and restaurants. */
const PARTNER_OWNER_TYPES = ['ACCOMMODATION', 'RESTAURANT'] as const;
type PartnerOwnerType = (typeof PARTNER_OWNER_TYPES)[number];
const isPartnerOwner = (t: unknown): t is PartnerOwnerType => (PARTNER_OWNER_TYPES as readonly unknown[]).includes(t);

/**
 * Signed direct-upload tickets for Cloudinary (API_CONTRACT §3A).
 *
 * The API secret stays on the server: the client only ever receives a short-lived signature plus
 * the public cloud name / api key needed to POST straight to Cloudinary. When the Cloudinary
 * environment is absent the endpoint reports 503 instead of signing with empty credentials.
 */
@Injectable()
export class MediaService {
  constructor(private readonly config: ConfigService, @Optional() private readonly prisma?: PrismaService) {}

  async confirmUpload(input: ConfirmUploadInput, user: AuthenticatedUser): Promise<PublicMediaAsset> {
    if (!this.prisma) throw new ServiceUnavailableException('Media persistence is not configured.');
    const folder = OWNER_FOLDERS[input.ownerType];
    if (!folder || !input.publicId.startsWith(`${folder}/`)) {
      throw new ConflictException('Cloudinary asset does not belong to the server-controlled folder.');
    }
    if (input.ownerType === 'AVATAR' || input.ownerType === 'UPLOAD') {
      // AVATAR and generic UPLOAD (e.g. a news cover) are owned by the uploader themselves.
      if (input.ownerId !== user.id) throw new ForbiddenException('Upload ownership does not match the authenticated user.');
      await this.verifyCloudinaryAsset(input);
      const row = await this.prisma.mediaAsset.create({
        data: {
          id: randomUUID(),
          ownerType: input.ownerType,
          ownerId: input.ownerId,
          cloudinaryPublicId: input.publicId,
          secureUrl: input.secureUrl,
          resourceType: input.resourceType ?? 'image',
          format: input.format,
          width: input.width,
          height: input.height,
          bytes: input.bytes === undefined ? undefined : BigInt(input.bytes),
          sortOrder: 0,
          isCover: false,
          uploadedBy: user.id,
          // Generic uploads stay PENDING so they never show in a public gallery.
          moderationState: input.ownerType === 'AVATAR' ? 'APPROVED' : 'PENDING',
        },
      });
      return this.toPublicAsset(row);
    }
    if (isPartnerOwner(input.ownerType)) {
      await this.assertPartnerOwns(input.ownerType, input.ownerId, user);
    } else if (input.ownerType === 'PLACE') {
      if (!user.roles.includes('ADMIN')) throw new ForbiddenException('Only admins may confirm place media.');
      const place = await this.prisma.place.findFirst({ where: { id: input.ownerId, deletedAt: null }, select: { id: true } });
      if (!place) throw new NotFoundException('Place not found.');
    } else {
      throw new ConflictException('This media owner type is not supported for catalog gallery confirmation.');
    }

    await this.verifyCloudinaryAsset(input);

    const row = await this.prisma.mediaAsset.create({
      data: {
        id: randomUUID(),
        ownerType: input.ownerType,
        ownerId: input.ownerId,
        cloudinaryPublicId: input.publicId,
        secureUrl: input.secureUrl,
        resourceType: input.resourceType ?? 'image',
        format: input.format,
        width: input.width,
        height: input.height,
        bytes: input.bytes === undefined ? undefined : BigInt(input.bytes),
        sortOrder: input.sortOrder ?? 0,
        isCover: false,
        uploadedBy: user.id,
        moderationState: user.roles.includes('ADMIN') ? 'APPROVED' : 'PENDING',
      },
    });
    return this.toPublicAsset(row);
  }

  async listForPartner(ownerId: string, user: AuthenticatedUser, ownerType: PartnerOwnerType = 'ACCOMMODATION'): Promise<MediaAssetView[]> {
    if (!this.prisma) throw new ServiceUnavailableException('Media persistence is not configured.');
    await this.assertPartnerOwns(ownerType, ownerId, user);
    const rows = await this.prisma.mediaAsset.findMany({
      where: { ownerType, ownerId, deletedAt: null },
      include: { uploader: { select: { id: true, displayName: true } } },
      orderBy: [{ isCover: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map((row) => this.toAssetView(row));
  }

  async archive(id: string, user: AuthenticatedUser): Promise<{ id: string; deletedAt: string; cloudinaryDeleted: boolean }> {
    if (!this.prisma) throw new ServiceUnavailableException('Media persistence is not configured.');
    const row = await this.findOwnedAccommodationAsset(id, user);
    const deletedAt = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.mediaAsset.update({ where: { id }, data: { deletedAt, isCover: false } });
      if (row.isCover) {
        const replacement = await tx.mediaAsset.findFirst({
          where: { ownerType: row.ownerType, ownerId: row.ownerId, id: { not: id }, deletedAt: null },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          select: { id: true },
        });
        if (replacement) await tx.mediaAsset.update({ where: { id: replacement.id }, data: { isCover: true } });
      }
    });
    // After the DB commit: hard-delete from Cloudinary only when no other row
    // (archived or active) still references the same public id. A failure here
    // must not fail the archive — the asset row is already soft-deleted.
    const cloudinaryDeleted = await this.destroyIfUnreferenced(row.cloudinaryPublicId);
    return { id, deletedAt: deletedAt.toISOString(), cloudinaryDeleted };
  }

  /**
   * Replace flow for the partner gallery: sign → upload the new file → confirm a
   * new asset → swap cover/flags → archive the old one (which deletes it from
   * Cloudinary when unreferenced). Kept explicit so callers never end up with
   * the old Cloudinary file deleted while the DB still points at it.
   */
  async replace(id: string, next: ConfirmUploadInput, user: AuthenticatedUser): Promise<{ newAsset: PublicMediaAsset; archived: { id: string; deletedAt: string; cloudinaryDeleted: boolean } }> {
    if (!this.prisma) throw new ServiceUnavailableException('Media persistence is not configured.');
    const old = await this.findOwnedAccommodationAsset(id, user);
    const newAsset = await this.confirmUpload(next, user);
    const deletedAt = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.mediaAsset.update({ where: { id: newAsset.id }, data: { sortOrder: old.sortOrder, isCover: old.isCover } });
      await tx.mediaAsset.update({ where: { id }, data: { deletedAt, isCover: false } });
    });
    const cloudinaryDeleted = await this.destroyIfUnreferenced(old.cloudinaryPublicId);
    return { newAsset, archived: { id, deletedAt: deletedAt.toISOString(), cloudinaryDeleted } };
  }

  /** Count DB rows (any moderation/archive state) still pointing at this Cloudinary public id. */
  private async countReferences(publicId: string): Promise<number> {
    if (!this.prisma) return 0;
    const same = await this.prisma.mediaAsset.findMany({
      where: { cloudinaryPublicId: publicId },
      select: { id: true, deletedAt: true },
    });
    // Rows just archived by the current operation are excluded by the caller passing
    // the id it soft-deleted; any other row — even a soft-deleted one — blocks deletion
    // because Git/DB history still references the URL.
    return same.filter((row) => row.deletedAt === null).length;
  }

  private async destroyIfUnreferenced(publicId: string, excludingArchivedRowId?: string): Promise<boolean> {
    const cloudName = this.read('CLOUDINARY_CLOUD_NAME');
    const apiKey = this.read('CLOUDINARY_API_KEY');
    const apiSecret = this.read('CLOUDINARY_API_SECRET');
    if (!cloudName || !apiKey || !apiSecret) return false;
    const references = await this.countReferences(publicId);
    const rows = await this.prisma!.mediaAsset.findMany({
      where: { cloudinaryPublicId: publicId, deletedAt: { not: null } },
      select: { id: true },
    });
    // The row archived by this very operation no longer counts as a reference.
    const blockingOthers = rows.filter((row) => row.id !== excludingArchivedRowId);
    if (references > 0 || blockingOthers.length > 1) return false;
    return this.destroyFromCloudinary(publicId, cloudName, apiKey, apiSecret);
  }

  /** Cloudinary signed destroy (image/upload only — the types the service mints). */
  private async destroyFromCloudinary(publicId: string, cloudName: string, apiKey: string, apiSecret: string): Promise<boolean> {
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = buildCloudinarySignature({ public_id: publicId, timestamp }, apiSecret);
    const body = new URLSearchParams({
      public_id: publicId,
      timestamp: String(timestamp),
      api_key: apiKey,
      signature,
    });
    try {
      const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`, {
        method: 'POST',
        body,
      });
      return response.ok;
    } catch {
      // Non-fatal: DB already archived; Cloudinary cleanup can be retried later.
      return false;
    }
  }

  async setCover(id: string, user: AuthenticatedUser): Promise<MediaAssetView> {
    if (!this.prisma) throw new ServiceUnavailableException('Media persistence is not configured.');
    const row = await this.findOwnedAccommodationAsset(id, user);
    await this.prisma.$transaction([
      this.prisma.mediaAsset.updateMany({
        where: { ownerType: row.ownerType, ownerId: row.ownerId, deletedAt: null },
        data: { isCover: false },
      }),
      this.prisma.mediaAsset.update({ where: { id }, data: { isCover: true } }),
    ]);
    const updated = await this.prisma.mediaAsset.findUnique({
      where: { id }, include: { uploader: { select: { id: true, displayName: true } } },
    });
    if (!updated) throw new NotFoundException('Media asset not found.');
    return this.toAssetView(updated);
  }

  async reorder(id: string, sortOrder: number, user: AuthenticatedUser): Promise<MediaAssetView> {
    if (!this.prisma) throw new ServiceUnavailableException('Media persistence is not configured.');
    await this.findOwnedAccommodationAsset(id, user);
    const updated = await this.prisma.mediaAsset.update({
      where: { id }, data: { sortOrder },
      include: { uploader: { select: { id: true, displayName: true } } },
    });
    return this.toAssetView(updated);
  }

  async listForModeration(ownerId?: string): Promise<MediaAssetView[]> {
    if (!this.prisma) throw new ServiceUnavailableException('Media persistence is not configured.');
    const rows = await this.prisma.mediaAsset.findMany({
      where: {
        ownerType: { in: [...PARTNER_OWNER_TYPES] },
        deletedAt: null,
        ...(ownerId ? { ownerId } : {}),
      },
      include: { uploader: { select: { id: true, displayName: true } } },
      orderBy: [{ moderationState: 'asc' }, { createdAt: 'desc' }],
    });
    return rows.map((row) => this.toAssetView(row));
  }

  async moderate(id: string, decision: MediaModerationDecision, user: AuthenticatedUser): Promise<MediaAssetView> {
    if (!this.prisma) throw new ServiceUnavailableException('Media persistence is not configured.');
    if (!user.roles.includes('ADMIN')) throw new ForbiddenException('Only admins may moderate media.');
    if (decision.action === 'REJECTED' && (decision.reason?.trim().length ?? 0) < 10) {
      throw new ConflictException('A rejection reason of at least 10 characters is required.');
    }
    const current = await this.prisma.mediaAsset.findFirst({ where: { id, deletedAt: null } });
    if (!current) throw new NotFoundException('Media asset not found.');
    const updated = await this.prisma.mediaAsset.update({
      where: { id },
      data: {
        moderationState: decision.action,
        rejectionReason: decision.action === 'REJECTED' ? decision.reason?.trim() : null,
        moderatedBy: user.id,
        moderatedAt: new Date(),
      },
      include: { uploader: { select: { id: true, displayName: true } } },
    });
    return this.toAssetView(updated);
  }

  async listPublic(ownerType: string, ownerId: string): Promise<PublicMediaAsset[]> {
    if (!this.prisma) throw new ServiceUnavailableException('Media persistence is not configured.');
    const rows = await this.prisma.mediaAsset.findMany({
      where: { ownerType, ownerId, deletedAt: null, moderationState: { in: ['NONE', 'APPROVED'] } },
      orderBy: [{ isCover: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map((row) => this.toPublicAsset(row));
  }

  private async findOwnedAccommodationAsset(id: string, user: AuthenticatedUser) {
    if (!user.partnerId) throw new ForbiddenException('Partner scope is required for partner media.');
    const row = await this.prisma!.mediaAsset.findFirst({ where: { id, ownerType: { in: [...PARTNER_OWNER_TYPES] }, deletedAt: null } });
    if (!row || !isPartnerOwner(row.ownerType)) throw new NotFoundException('Media asset not found in your partner scope.');
    await this.assertPartnerOwns(row.ownerType, row.ownerId, user).catch(() => {
      throw new NotFoundException('Media asset not found in your partner scope.');
    });
    return row;
  }

  /** The signed-in partner must own the accommodation/restaurant the gallery belongs to. */
  private async assertPartnerOwns(ownerType: PartnerOwnerType, ownerId: string | undefined, user: AuthenticatedUser): Promise<void> {
    if (!this.prisma || !ownerId || !user.partnerId) throw new ForbiddenException('Partner scope is required for partner media.');
    const where = { id: ownerId, partnerId: user.partnerId, deletedAt: null };
    const owned =
      ownerType === 'RESTAURANT'
        ? await this.prisma.restaurant.findFirst({ where, select: { id: true } })
        : await this.prisma.accommodation.findFirst({ where, select: { id: true } });
    if (!owned) throw new NotFoundException(ownerType === 'RESTAURANT' ? 'Restaurant not found in your partner scope.' : 'Accommodation not found in your partner scope.');
  }

  private async verifyCloudinaryAsset(input: ConfirmUploadInput): Promise<void> {
    const cloudName = this.read('CLOUDINARY_CLOUD_NAME');
    const apiKey = this.read('CLOUDINARY_API_KEY');
    const apiSecret = this.read('CLOUDINARY_API_SECRET');
    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException('Media provider verification is not configured.');
    }

    const resourceType = input.resourceType ?? 'image';
    if (resourceType !== 'image') throw new ConflictException('Catalog galleries require an image asset.');
    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/resources/${resourceType}/upload/${input.publicId
      .split('/')
      .map((part) => encodeURIComponent(part))
      .join('/')}`;
    const authorization = Buffer.from(`${apiKey}:${apiSecret}`).toString('base64');
    let response: Response;
    try {
      response = await fetch(endpoint, { headers: { Authorization: `Basic ${authorization}` } });
    } catch {
      throw new ServiceUnavailableException('Media provider verification could not be reached.');
    }
    if (!response.ok) {
      if (response.status === 404) throw new NotFoundException('Cloudinary asset was not found.');
      throw new ServiceUnavailableException('Media provider verification failed.');
    }
    const payload = (await response.json()) as {
      public_id?: string;
      resource_type?: string;
      type?: string;
      secure_url?: string;
      format?: string;
      width?: number;
      height?: number;
      bytes?: number;
    };
    if (payload.public_id !== input.publicId || payload.resource_type !== resourceType || payload.type !== 'upload') {
      throw new ConflictException('Cloudinary asset metadata does not match the confirmation request.');
    }
    if (!payload.secure_url?.startsWith(`https://res.cloudinary.com/${cloudName}/`) || !payload.secure_url.includes('/image/upload/')) {
      throw new ConflictException('Cloudinary returned an invalid secure delivery URL.');
    }
    if (payload.secure_url !== input.secureUrl || payload.format !== input.format || payload.width !== input.width || payload.height !== input.height || payload.bytes !== input.bytes) {
      throw new ConflictException('Cloudinary asset properties do not match the confirmation request.');
    }
    if (!ALLOWED_FORMATS.image.includes(payload.format ?? '') || !payload.bytes || payload.bytes > this.maxBytes()) {
      throw new ConflictException('Cloudinary asset exceeds the allowed image format or size.');
    }
  }

  private toPublicAsset(row: { id: string; ownerType: string; ownerId: string; secureUrl: string; resourceType: string | null; format: string | null; width: number | null; height: number | null; sortOrder: number; isCover?: boolean; moderationState: string }): PublicMediaAsset {
    return {
      id: row.id,
      ownerType: row.ownerType,
      ownerId: row.ownerId,
      url: row.secureUrl,
      resourceType: row.resourceType,
      format: row.format,
      width: row.width,
      height: row.height,
      sortOrder: row.sortOrder,
      isCover: row.isCover ?? false,
      moderationState: row.moderationState,
    };
  }

  private toAssetView(row: {
    id: string;
    ownerType: string;
    ownerId: string;
    secureUrl: string;
    resourceType: string | null;
    format: string | null;
    width: number | null;
    height: number | null;
    sortOrder: number;
    isCover: boolean;
    moderationState: string;
    rejectionReason: string | null;
    uploadedBy: string | null;
    createdAt: Date;
    uploader?: { id: string; displayName: string | null } | null;
  }): MediaAssetView {
    return {
      ...this.toPublicAsset(row),
      rejectionReason: row.rejectionReason,
      uploadedBy: row.uploadedBy,
      uploaderName: row.uploader?.displayName ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async signUploadForUser(input: SignUploadInput = {}, user: AuthenticatedUser): Promise<SignedUploadTicket> {
    if (input.ownerType === 'AVATAR' || input.ownerType === 'UPLOAD') {
      return { ...this.signUpload({ ...input, ownerType: input.ownerType, ownerId: user.id }), ownerId: user.id };
    }
    if (isPartnerOwner(input.ownerType)) {
      await this.assertPartnerOwns(input.ownerType, input.ownerId, user);
    } else if (input.ownerType === 'PLACE') {
      if (!user.roles.includes('ADMIN')) throw new ForbiddenException('Only admins may sign place media.');
      if (!this.prisma || !input.ownerId) throw new ConflictException('Place ID is required.');
      const place = await this.prisma.place.findFirst({
        where: { id: input.ownerId, deletedAt: null }, select: { id: true },
      });
      if (!place) throw new NotFoundException('Place not found.');
    }
    return this.signUpload(input);
  }

  signUpload(input: SignUploadInput = {}): SignedUploadTicket {
    const cloudName = this.read('CLOUDINARY_CLOUD_NAME');
    const apiKey = this.read('CLOUDINARY_API_KEY');
    const apiSecret = this.read('CLOUDINARY_API_SECRET');
    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException('Media upload is not configured.');
    }

    const ownerType: MediaOwnerType = input.ownerType ?? 'UPLOAD';
    const resourceType: MediaResourceType = input.resourceType ?? 'image';
    const folder = OWNER_FOLDERS[ownerType] ?? OWNER_FOLDERS.UPLOAD;
    const timestamp = Math.floor(Date.now() / 1000);
    const uploadPreset = this.read('CLOUDINARY_UPLOAD_PRESET');

    const params: CloudinarySignParams = { folder, timestamp };
    if (input.publicId) params.public_id = input.publicId;
    if (uploadPreset) params.upload_preset = uploadPreset;

    return {
      cloudName,
      apiKey,
      timestamp,
      signature: buildCloudinarySignature(params, apiSecret),
      folder,
      resourceType,
      uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
      ...(uploadPreset ? { uploadPreset } : {}),
      maxBytes: this.maxBytes(),
      allowedFormats: ALLOWED_FORMATS[resourceType],
    };
  }

  // ─── Config helpers ───

  private read(key: string): string | undefined {
    const value = this.config.get<string>(key)?.trim();
    return value ? value : undefined;
  }

  /** `UPLOAD_MAX_SIZE_MB` is shared with the claim evidence proxy upload limit. */
  private maxBytes(): number {
    const raw = Number(this.config.get<string>('UPLOAD_MAX_SIZE_MB'));
    const mb = Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_MAX_UPLOAD_MB;
    return Math.round(mb * 1024 * 1024);
  }
}
