import { ConflictException, ForbiddenException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { UserRoleEnum } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { buildCloudinarySignature } from './cloudinary-signature';
import { MediaService } from './media.service';

const SECRET = 'server-only-secret';
const TIMESTAMP_SECONDS = 1700000000;

function configWith(values: Record<string, string | undefined>): ConfigService {
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

const configured = {
  CLOUDINARY_CLOUD_NAME: 'vivugo-cloud',
  CLOUDINARY_API_KEY: '1234567890',
  CLOUDINARY_API_SECRET: SECRET,
};

describe('MediaService', () => {
  const partnerUser = { id: 'user-1', partnerId: 'partner-1', roles: [UserRoleEnum.PARTNER] } as never;

  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(TIMESTAMP_SECONDS * 1000);
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        public_id: 'vivugo/accommodations/room',
        resource_type: 'image',
        type: 'upload',
        secure_url: 'https://res.cloudinary.com/vivugo-cloud/image/upload/v1/vivugo/accommodations/room.jpg',
        format: 'jpg',
        width: 1200,
        height: 800,
        bytes: 450000,
      }),
    } as Response);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('503s when Cloudinary is not configured', () => {
    const service = new MediaService(configWith({}));
    expect(() => service.signUpload()).toThrow(ServiceUnavailableException);
  });

  it('503s when only part of the Cloudinary config is present', () => {
    const service = new MediaService(
      configWith({ ...configured, CLOUDINARY_API_SECRET: undefined })
    );
    expect(() => service.signUpload()).toThrow(ServiceUnavailableException);
  });

  it('returns a signed ticket with the server-chosen folder and never the secret', () => {
    const service = new MediaService(configWith(configured));

    const ticket = service.signUpload({ ownerType: 'AVATAR', publicId: 'abc' });

    expect(ticket).toEqual({
      cloudName: 'vivugo-cloud',
      apiKey: '1234567890',
      timestamp: TIMESTAMP_SECONDS,
      signature: buildCloudinarySignature(
        { folder: 'vivugo/avatars', timestamp: TIMESTAMP_SECONDS, public_id: 'abc' },
        SECRET
      ),
      folder: 'vivugo/avatars',
      resourceType: 'image',
      uploadUrl: 'https://api.cloudinary.com/v1_1/vivugo-cloud/image/upload',
      maxBytes: 10 * 1024 * 1024,
      allowedFormats: ['jpg', 'jpeg', 'png', 'webp'],
    });
    expect(JSON.stringify(ticket)).not.toContain(SECRET);
  });

  it('defaults to the generic uploads folder and image resource', () => {
    const service = new MediaService(configWith(configured));
    const ticket = service.signUpload();
    expect(ticket.folder).toBe('vivugo/uploads');
    expect(ticket.resourceType).toBe('image');
    expect(ticket.uploadPreset).toBeUndefined();
  });

  it('signs the configured upload preset and reflects raw/pdf limits', () => {
    const service = new MediaService(
      configWith({ ...configured, CLOUDINARY_UPLOAD_PRESET: 'signed-preset' })
    );

    const ticket = service.signUpload({ ownerType: 'ACCOMMODATION', resourceType: 'raw' });

    expect(ticket.uploadPreset).toBe('signed-preset');
    expect(ticket.folder).toBe('vivugo/accommodations');
    expect(ticket.resourceType).toBe('raw');
    expect(ticket.allowedFormats).toEqual(['pdf']);
    expect(ticket.signature).toBe(
      buildCloudinarySignature(
        {
          folder: 'vivugo/accommodations',
          timestamp: TIMESTAMP_SECONDS,
          upload_preset: 'signed-preset',
        },
        SECRET
      )
    );
  });

  it('honours UPLOAD_MAX_SIZE_MB and ignores a non-numeric value', () => {
    const sized = new MediaService(configWith({ ...configured, UPLOAD_MAX_SIZE_MB: '25' }));
    expect(sized.signUpload().maxBytes).toBe(25 * 1024 * 1024);

    const invalid = new MediaService(configWith({ ...configured, UPLOAD_MAX_SIZE_MB: 'big' }));
    expect(invalid.signUpload().maxBytes).toBe(10 * 1024 * 1024);
  });

  it('scopes avatar signing to the authenticated VivuGo user id', async () => {
    const service = new MediaService(configWith(configured));

    await expect(
      service.signUploadForUser({ ownerType: 'AVATAR' }, {
        id: 'vivugo-user-1',
        partnerId: null,
        roles: [UserRoleEnum.USER],
      } as never),
    ).resolves.toEqual(expect.objectContaining({
      ownerId: 'vivugo-user-1',
      folder: 'vivugo/avatars',
    }));
  });

  it('scopes generic UPLOAD signing to the uploader and keeps confirmed uploads PENDING', async () => {
    const service = new MediaService(configWith(configured), {
      mediaAsset: { create: jest.fn().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({ ...data, sortOrder: 0, isCover: false })) },
    } as never);
    const user = { id: 'vivugo-user-1', partnerId: null, roles: [UserRoleEnum.USER] } as never;

    await expect(service.signUploadForUser({ ownerType: 'UPLOAD', ownerId: 'someone-else' }, user)).resolves.toEqual(
      expect.objectContaining({ ownerId: 'vivugo-user-1', folder: 'vivugo/uploads' }),
    );

    const input = {
      ownerType: 'UPLOAD' as const,
      ownerId: 'vivugo-user-1',
      publicId: 'vivugo/uploads/cover',
      secureUrl: 'https://res.cloudinary.com/vivugo-cloud/image/upload/v1/vivugo/uploads/cover.jpg',
      resourceType: 'image' as const,
      format: 'jpg',
      width: 800,
      height: 600,
      bytes: 1000,
    };
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ public_id: input.publicId, resource_type: 'image', type: 'upload', secure_url: input.secureUrl, format: 'jpg', width: 800, height: 600, bytes: 1000 }),
    } as Response);
    await expect(service.confirmUpload(input, user)).resolves.toEqual(expect.objectContaining({ moderationState: 'PENDING' }));
    await expect(service.confirmUpload({ ...input, ownerId: 'other-user' }, user)).rejects.toThrow('ownership');
  });

  it('confirms an avatar only for the authenticated VivuGo user', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        public_id: 'vivugo/avatars/avatar',
        resource_type: 'image',
        type: 'upload',
        secure_url: 'https://res.cloudinary.com/vivugo-cloud/image/upload/v1/vivugo/avatars/avatar.jpg',
        format: 'jpg',
        width: 1200,
        height: 800,
        bytes: 450000,
      }),
    } as Response);
    const create = jest.fn().mockResolvedValue({
      id: 'media-avatar-1',
      ownerType: 'AVATAR',
      ownerId: 'vivugo-user-1',
      secureUrl: 'https://res.cloudinary.com/vivugo-cloud/image/upload/v1/vivugo/avatars/avatar.jpg',
      resourceType: 'image',
      format: 'jpg',
      width: 1200,
      height: 800,
      sortOrder: 0,
      isCover: false,
      moderationState: 'APPROVED',
    });
    const service = new MediaService(configWith(configured), {
      mediaAsset: { create },
    } as never);
    const input = {
      ownerType: 'AVATAR' as const,
      ownerId: 'vivugo-user-1',
      publicId: 'vivugo/avatars/avatar',
      secureUrl: 'https://res.cloudinary.com/vivugo-cloud/image/upload/v1/vivugo/avatars/avatar.jpg',
      resourceType: 'image' as const,
      format: 'jpg',
      width: 1200,
      height: 800,
      bytes: 450000,
    };

    await expect(service.confirmUpload(input, {
      id: 'vivugo-user-1',
      partnerId: null,
      roles: [UserRoleEnum.USER],
    } as never)).resolves.toEqual(expect.objectContaining({
      id: 'media-avatar-1',
      ownerType: 'AVATAR',
      moderationState: 'APPROVED',
    }));
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ ownerType: 'AVATAR', ownerId: 'vivugo-user-1', uploadedBy: 'vivugo-user-1' }),
    }));

    await expect(service.confirmUpload(input, {
      id: 'another-user',
      partnerId: null,
      roles: [UserRoleEnum.USER],
    } as never)).rejects.toThrow(ForbiddenException);
  });

  it('scopes signing to the owned listing and never signs an unowned accommodation', async () => {
    const findFirst = jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'accommodation-1' });
    const service = new MediaService(configWith(configured), {
      accommodation: { findFirst },
    } as never);
    await expect(service.signUploadForUser({ ownerType: 'ACCOMMODATION', ownerId: 'accommodation-1' }, partnerUser)).rejects.toThrow(NotFoundException);
    const ticket = await service.signUploadForUser({ ownerType: 'ACCOMMODATION', ownerId: 'accommodation-1' }, partnerUser);
    expect(ticket.folder).toBe('vivugo/accommodations');
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'accommodation-1', partnerId: 'partner-1', deletedAt: null },
    }));
  });

  it('rejects Partner signing of place media', async () => {
    const service = new MediaService(configWith(configured));
    await expect(service.signUploadForUser({ ownerType: 'PLACE', ownerId: 'place-1' }, partnerUser)).rejects.toThrow(ForbiddenException);
  });

  it('confirms a Cloudinary accommodation asset only inside partner scope', async () => {
    const create = jest.fn().mockResolvedValue({
      id: 'media-1', ownerType: 'ACCOMMODATION', ownerId: 'accommodation-1',
      secureUrl: 'https://res.cloudinary.com/vivugo-cloud/image/upload/v1/vivugo/accommodations/room.jpg',
      resourceType: 'image', format: 'jpg', width: 1200, height: 800, sortOrder: 0,
      moderationState: 'PENDING',
    });
    const service = new MediaService(configWith(configured), {
      accommodation: { findFirst: jest.fn().mockResolvedValue({ id: 'accommodation-1' }) },
      mediaAsset: { create },
    } as never);

    await expect(service.confirmUpload({
      ownerType: 'ACCOMMODATION', ownerId: 'accommodation-1',
      publicId: 'vivugo/accommodations/room',
      secureUrl: 'https://res.cloudinary.com/vivugo-cloud/image/upload/v1/vivugo/accommodations/room.jpg',
      resourceType: 'image', format: 'jpg', width: 1200, height: 800, bytes: 450000,
    }, partnerUser)).resolves.toEqual(expect.objectContaining({ id: 'media-1', moderationState: 'PENDING' }));
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ uploadedBy: 'user-1', moderationState: 'PENDING' }) }));
  });

  it('rejects unscoped accommodation, non-Cloudinary, and wrong-folder confirmations', async () => {
    const service = new MediaService(configWith(configured), {
      accommodation: { findFirst: jest.fn().mockResolvedValue(null) },
      mediaAsset: { create: jest.fn() },
    } as never);
    const input = { ownerType: 'ACCOMMODATION' as const, ownerId: 'accommodation-1', publicId: 'vivugo/accommodations/room', secureUrl: 'https://res.cloudinary.com/vivugo-cloud/image/upload/v1/vivugo/accommodations/room.jpg', resourceType: 'image' as const, format: 'jpg', width: 1200, height: 800, bytes: 450000 };
    await expect(service.confirmUpload(input, partnerUser)).rejects.toThrow(NotFoundException);

    const scoped = new MediaService(configWith(configured), {
      accommodation: { findFirst: jest.fn().mockResolvedValue({ id: 'accommodation-1' }) },
      mediaAsset: { create: jest.fn() },
    } as never);
    await expect(scoped.confirmUpload({ ...input, secureUrl: 'https://example.com/room.jpg' }, partnerUser)).rejects.toThrow(ConflictException);
    await expect(scoped.confirmUpload({ ...input, publicId: 'vivugo/uploads/room', secureUrl: 'https://res.cloudinary.com/vivugo/image/upload/room.jpg' }, partnerUser)).rejects.toThrow(ConflictException);
  });

  it('requires a rejection reason and records approval/rejection metadata', async () => {
    const update = jest.fn().mockResolvedValue({
      id: 'media-1', ownerType: 'ACCOMMODATION', ownerId: 'accommodation-1', secureUrl: 'https://res.cloudinary.com/vivugo-cloud/image/upload/room.jpg',
      resourceType: 'image', format: 'jpg', width: 1200, height: 800, sortOrder: 0, isCover: false,
      moderationState: 'REJECTED', rejectionReason: 'Ảnh không thể hiện đúng phòng.', uploadedBy: 'user-1', createdAt: new Date('2026-09-21T00:00:00Z'), uploader: { id: 'user-1', displayName: 'Partner' },
    });
    const service = new MediaService(configWith(configured), {
      mediaAsset: { findFirst: jest.fn().mockResolvedValue({ id: 'media-1', deletedAt: null }), update },
    } as never);
    const admin = { id: 'admin-1', roles: [UserRoleEnum.ADMIN] } as never;
    await expect(service.moderate('media-1', { action: 'REJECTED', reason: 'ngắn' }, admin)).rejects.toThrow(ConflictException);
    await service.moderate('media-1', { action: 'REJECTED', reason: 'Ảnh không thể hiện đúng phòng.' }, admin);
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ moderationState: 'REJECTED', moderatedBy: 'admin-1' }) }));
  });
});
