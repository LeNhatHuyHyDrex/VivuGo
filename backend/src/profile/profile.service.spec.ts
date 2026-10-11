import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { ProfileService } from './profile.service';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const NOW = new Date('2026-09-20T10:00:00.000Z');

function userRow(over: Record<string, unknown> = {}) {
  return {
    id: USER_ID,
    firebaseUid: 'firebase-uid',
    email: 'lan@example.com',
    phone: null,
    displayName: 'Lan',
    avatarUrl: null,
    status: 'ACTIVE',
    primaryRole: 'USER',
    locale: 'vi-VN',
    timezone: 'Asia/Ho_Chi_Minh',
    lastLoginAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
    ...over,
  };
}

function preferenceRow(over: Record<string, unknown> = {}) {
  return {
    userId: USER_ID,
    travelStyles: ['beach'],
    budgetLevel: 'MEDIUM',
    dietary: ['vegetarian'],
    preferredTransport: ['motorbike'],
    notifyEmail: true,
    notifyPush: false,
    updatedAt: NOW,
    ...over,
  };
}

function createPrismaMock() {
  return {
    user: { findUnique: jest.fn(), update: jest.fn() },
    userPreference: { findUnique: jest.fn(), upsert: jest.fn() },
    favorite: { findMany: jest.fn(), upsert: jest.fn(), deleteMany: jest.fn() },
  };
}

describe('ProfileService', () => {
  let prisma: Record<string, any>;
  let profile: ProfileService;

  beforeEach(() => {
    prisma = createPrismaMock();
    profile = new ProfileService(prisma as unknown as PrismaService);
  });

  describe('favorites', () => {
    const PLACE_ID = '22222222-2222-4222-8222-222222222222';

    it('lists saved places newest first', async () => {
      prisma.favorite.findMany.mockResolvedValue([
        { entityType: 'PLACE', entityId: PLACE_ID, createdAt: NOW },
      ]);

      const rows = await profile.listFavorites(USER_ID);

      expect(prisma.favorite.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: USER_ID } }),
      );
      expect(rows).toEqual([{ entityType: 'PLACE', entityId: PLACE_ID, createdAt: NOW.toISOString() }]);
    });

    it('adds a favorite idempotently and normalizes legacy types', async () => {
      prisma.favorite.upsert.mockResolvedValue({
        entityType: 'PLACE',
        entityId: PLACE_ID,
        createdAt: NOW,
      });

      const row = await profile.addFavorite(USER_ID, 'ATTRACTION', PLACE_ID);

      expect(prisma.favorite.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId_entityType_entityId: { userId: USER_ID, entityType: 'PLACE', entityId: PLACE_ID } },
        }),
      );
      expect(row.entityType).toBe('PLACE');
    });

    it('rejects non-catalog references', async () => {
      prisma.favorite.upsert.mockResolvedValue({ entityType: 'ACCOMMODATION', entityId: PLACE_ID, createdAt: NOW });
      await expect(profile.addFavorite(USER_ID, 'PLACE', 'not-a-uuid')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(profile.addFavorite(USER_ID, 'HOTEL', PLACE_ID)).resolves.toBeDefined();
      await expect(profile.addFavorite(USER_ID, 'VIDEO', PLACE_ID)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(prisma.favorite.upsert).toHaveBeenCalledTimes(1);
    });

    it('removes a favorite idempotently', async () => {
      prisma.favorite.deleteMany.mockResolvedValue({ count: 1 });

      await expect(profile.removeFavorite(USER_ID, 'PLACE', PLACE_ID)).resolves.toEqual({ deleted: true });
      await expect(
        profile.removeFavorite(USER_ID, 'PLACE', '00000000-0000-4000-8000-000000000000'),
      ).resolves.toBeDefined();
    });
  });

  describe('getProfile', () => {
    it('returns the mapped account and 404s missing or soft-deleted users', async () => {
      prisma.user.findUnique.mockResolvedValue(userRow());
      await expect(profile.getProfile(USER_ID)).resolves.toMatchObject({
        id: USER_ID,
        displayName: 'Lan',
        locale: 'vi-VN',
      });

      prisma.user.findUnique.mockResolvedValue(null);
      await expect(profile.getProfile(USER_ID)).rejects.toThrow(NotFoundException);

      prisma.user.findUnique.mockResolvedValue(userRow({ deletedAt: NOW }));
      await expect(profile.getProfile(USER_ID)).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateProfile', () => {
    beforeEach(() => {
      prisma.user.findUnique.mockResolvedValue(userRow());
      prisma.user.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
        userRow(data)
      );
    });

    it('normalises display name and avatar before saving', async () => {
      const updated = await profile.updateProfile(USER_ID, {
        displayName: '  Ngọc Lan  ',
        avatarUrl: 'https://cdn.example.com/avatar.png',
      });

      expect(updated.displayName).toBe('Ngọc Lan');
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: USER_ID },
          data: expect.objectContaining({
            displayName: 'Ngọc Lan',
            avatarUrl: 'https://cdn.example.com/avatar.png',
          }),
        })
      );
    });

    it('allows clearing nullable fields', async () => {
      await profile.updateProfile(USER_ID, { displayName: '   ', avatarUrl: '' });
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ displayName: null, avatarUrl: null }) })
      );
    });

    it('rejects an unsafe avatar scheme, a malformed locale, and an over-long name', async () => {
      await expect(
        profile.updateProfile(USER_ID, { avatarUrl: 'javascript:alert(1)' })
      ).rejects.toThrow(BadRequestException);
      await expect(profile.updateProfile(USER_ID, { locale: 'vietnamese' })).rejects.toThrow(
        BadRequestException
      );
      await expect(
        profile.updateProfile(USER_ID, { displayName: 'x'.repeat(81) })
      ).rejects.toThrow(BadRequestException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('preferences', () => {
    it('returns schema defaults before the first save', async () => {
      prisma.userPreference.findUnique.mockResolvedValue(null);
      await expect(profile.getPreferences(USER_ID)).resolves.toEqual({
        travelStyles: [],
        budgetLevel: null,
        dietary: [],
        preferredTransport: [],
        notifyEmail: true,
        notifyPush: true,
        updatedAt: null,
      });
    });

    it('returns the persisted row when present', async () => {
      prisma.userPreference.findUnique.mockResolvedValue(preferenceRow());
      await expect(profile.getPreferences(USER_ID)).resolves.toMatchObject({
        travelStyles: ['beach'],
        notifyPush: false,
        updatedAt: NOW.toISOString(),
      });
    });

    it('upserts a partial patch with defaults on create', async () => {
      prisma.user.findUnique.mockResolvedValue(userRow());
      prisma.userPreference.upsert.mockImplementation(
        async ({ create, update }: { create: Record<string, unknown>; update: Record<string, unknown> }) =>
          preferenceRow({ ...create, ...update })
      );

      const saved = await profile.updatePreferences(USER_ID, {
        travelStyles: ['beach', 'beach', '  food  '],
        notifyPush: false,
      });

      expect(saved).toMatchObject({ travelStyles: ['beach', 'food'], notifyPush: false });
      const call = prisma.userPreference.upsert.mock.calls[0][0];
      expect(call.where).toEqual({ userId: USER_ID });
      expect(call.create).toMatchObject({ userId: USER_ID, notifyEmail: true, dietary: [] });
      expect(call.update).toMatchObject({ travelStyles: ['beach', 'food'], notifyPush: false });
    });

    it('rejects malformed preference payloads', async () => {
      prisma.user.findUnique.mockResolvedValue(userRow());
      await expect(
        profile.updatePreferences(USER_ID, { travelStyles: 'beach' as unknown as string[] })
      ).rejects.toThrow(BadRequestException);
      await expect(
        profile.updatePreferences(USER_ID, { notifyEmail: 'yes' as unknown as boolean })
      ).rejects.toThrow(BadRequestException);
      expect(prisma.userPreference.upsert).not.toHaveBeenCalled();
    });
  });
});
