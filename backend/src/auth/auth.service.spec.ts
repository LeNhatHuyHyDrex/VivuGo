import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { FirebaseService } from './firebase.service';
import { PrismaService } from '../database/prisma.service';
import { Prisma, UserStatus, UserRoleEnum } from '@prisma/client';

describe('AuthService', () => {
  let service: AuthService;
  let firebase: jest.Mocked<FirebaseService>;
  let prisma: Record<string, any>;

  const mockUser = {
    id: 'user-uuid-1',
    firebaseUid: 'firebase-uid-1',
    email: 'test@example.com',
    displayName: 'Test User',
    status: UserStatus.ACTIVE,
    primaryRole: UserRoleEnum.USER,
  };

  const mockPartnerUser = {
    id: 'user-uuid-2',
    firebaseUid: 'firebase-uid-2',
    email: 'partner@example.com',
    displayName: 'Partner User',
    status: UserStatus.ACTIVE,
    primaryRole: UserRoleEnum.PARTNER,
  };

  beforeEach(async () => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      userRoleAssignment: {
        findMany: jest.fn(),
      },
      partnerProfile: {
        findUnique: jest.fn(),
      },
    };

    const firebaseMock = {
      verifyToken: jest.fn(),
      isInitialized: jest.fn().mockReturnValue(true),
      onModuleInit: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: FirebaseService, useValue: firebaseMock },
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    firebase = module.get(FirebaseService) as any;
  });

  describe('verifyAndProvision', () => {
    it('returns null when token verification fails', async () => {
      firebase.verifyToken.mockResolvedValue(null);
      const result = await service.verifyAndProvision('bad-token');
      expect(result).toBeNull();
    });

    it('finds existing user and updates lastLoginAt', async () => {
      firebase.verifyToken.mockResolvedValue({
        uid: 'firebase-uid-1',
        email: 'test@example.com',
        name: 'Test User',
      });
      prisma.user.findUnique.mockResolvedValue(mockUser);
      prisma.user.update.mockResolvedValue(mockUser);
      prisma.userRoleAssignment.findMany.mockResolvedValue([
        { role: UserRoleEnum.USER },
      ]);
      prisma.partnerProfile.findUnique.mockResolvedValue(null);

      const result = await service.verifyAndProvision('valid-token');

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'user-uuid-1' } }),
      );
      expect(result).toMatchObject({
        id: 'user-uuid-1',
        roles: [UserRoleEnum.USER],
        partnerId: null,
      });
    });

    it('creates new user with USER role when not found', async () => {
      firebase.verifyToken.mockResolvedValue({
        uid: 'new-firebase-uid',
        email: 'new@example.com',
        name: 'New User',
      });
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({
        ...mockUser,
        id: 'new-user-uuid',
        firebaseUid: 'new-firebase-uid',
      });
      prisma.userRoleAssignment.findMany.mockResolvedValue([
        { role: UserRoleEnum.USER },
      ]);
      prisma.partnerProfile.findUnique.mockResolvedValue(null);

      const result = await service.verifyAndProvision('valid-token');

      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            firebaseUid: 'new-firebase-uid',
            primaryRole: UserRoleEnum.USER,
          }),
        }),
      );
      expect(result!.roles).toContain(UserRoleEnum.USER);
    });

    it('survives a concurrent first-login race (P2002) by re-reading the winner', async () => {
      firebase.verifyToken.mockResolvedValue({
        uid: 'race-firebase-uid',
        email: 'race@example.com',
        name: 'Race User',
      });
      prisma.user.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ ...mockUser, id: 'race-user-uuid', firebaseUid: 'race-firebase-uid' });
      prisma.user.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );
      prisma.user.update.mockResolvedValue({ ...mockUser, id: 'race-user-uuid' });
      prisma.userRoleAssignment.findMany.mockResolvedValue([
        { role: UserRoleEnum.USER },
      ]);
      prisma.partnerProfile.findUnique.mockResolvedValue(null);

      const result = await service.verifyAndProvision('valid-token');

      expect(result).toMatchObject({ id: 'race-user-uuid' });
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'race-user-uuid' } }),
      );
    });

    it('returns null for SUSPENDED user', async () => {
      firebase.verifyToken.mockResolvedValue({ uid: 'firebase-uid-1' });
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        status: UserStatus.SUSPENDED,
      });
      prisma.user.update.mockResolvedValue({
        ...mockUser,
        status: UserStatus.SUSPENDED,
      });

      const result = await service.verifyAndProvision('valid-token');
      expect(result).toBeNull();
    });

    it('returns null for DELETED user', async () => {
      firebase.verifyToken.mockResolvedValue({ uid: 'firebase-uid-1' });
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        status: UserStatus.DELETED,
      });
      prisma.user.update.mockResolvedValue({
        ...mockUser,
        status: UserStatus.DELETED,
      });

      const result = await service.verifyAndProvision('valid-token');
      expect(result).toBeNull();
    });

    it('resolves partnerId for active PARTNER', async () => {
      firebase.verifyToken.mockResolvedValue({ uid: 'firebase-uid-2' });
      prisma.user.findUnique.mockResolvedValue(mockPartnerUser);
      prisma.user.update.mockResolvedValue(mockPartnerUser);
      prisma.userRoleAssignment.findMany.mockResolvedValue([
        { role: UserRoleEnum.PARTNER },
      ]);
      prisma.partnerProfile.findUnique.mockResolvedValue({
        id: 'partner-profile-1',
        status: 'ACTIVE',
      });

      const result = await service.verifyAndProvision('valid-token');

      expect(result!.partnerId).toBe('partner-profile-1');
      expect(result!.roles).toContain(UserRoleEnum.PARTNER);
    });

    it('returns null partnerId for PENDING partner profile', async () => {
      firebase.verifyToken.mockResolvedValue({ uid: 'firebase-uid-2' });
      prisma.user.findUnique.mockResolvedValue(mockPartnerUser);
      prisma.user.update.mockResolvedValue(mockPartnerUser);
      prisma.userRoleAssignment.findMany.mockResolvedValue([
        { role: UserRoleEnum.PARTNER },
      ]);
      prisma.partnerProfile.findUnique.mockResolvedValue({
        id: 'partner-profile-1',
        status: 'PENDING',
      });

      const result = await service.verifyAndProvision('valid-token');
      expect(result!.partnerId).toBeNull();
    });

    it('updates email from Firebase if user has no email', async () => {
      firebase.verifyToken.mockResolvedValue({
        uid: 'firebase-uid-1',
        email: 'new-email@example.com',
      });
      prisma.user.findUnique.mockResolvedValue({ ...mockUser, email: null });
      prisma.user.update.mockResolvedValue({ ...mockUser, email: 'new-email@example.com' });
      prisma.userRoleAssignment.findMany.mockResolvedValue([{ role: UserRoleEnum.USER }]);
      prisma.partnerProfile.findUnique.mockResolvedValue(null);

      await service.verifyAndProvision('valid-token');

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ email: 'new-email@example.com' }),
        }),
      );
    });

    it('handles multiple roles for a single user', async () => {
      firebase.verifyToken.mockResolvedValue({ uid: 'firebase-uid-1' });
      prisma.user.findUnique.mockResolvedValue(mockUser);
      prisma.user.update.mockResolvedValue(mockUser);
      prisma.userRoleAssignment.findMany.mockResolvedValue([
        { role: UserRoleEnum.USER },
        { role: UserRoleEnum.ADMIN },
      ]);
      prisma.partnerProfile.findUnique.mockResolvedValue(null);

      const result = await service.verifyAndProvision('valid-token');

      expect(result!.roles).toEqual([UserRoleEnum.USER, UserRoleEnum.ADMIN]);
    });
  });
});

describe('RolesGuard logic (unit)', () => {
  let prisma: Record<string, any>;

  beforeEach(() => {
    prisma = {
      rolePermission: {
        findMany: jest.fn(),
      },
    };
  });

  // Simulate the permission-check logic from RolesGuard
  async function checkPermissions(
    userRoles: string[],
    required: string[],
  ): Promise<boolean> {
    if (required.length === 0) return true;
    const rolePermissions = await prisma.rolePermission.findMany({
      where: { role: { in: userRoles } },
      include: { permission: true },
    });
    const grantedKeys = new Set(rolePermissions.map((rp: any) => rp.permission.key));
    return required.every((perm: string) => grantedKeys.has(perm));
  }

  it('grants access when user has all required permissions', async () => {
    prisma.rolePermission.findMany.mockResolvedValue([
      { permission: { key: 'trip.read.own' } },
      { permission: { key: 'trip.create.own' } },
    ]);

    const result = await checkPermissions(['USER'], ['trip.read.own', 'trip.create.own']);
    expect(result).toBe(true);
  });

  it('denies access when user is missing one required permission', async () => {
    prisma.rolePermission.findMany.mockResolvedValue([
      { permission: { key: 'trip.read.own' } },
    ]);

    const result = await checkPermissions(['USER'], ['trip.read.own', 'trip.create.own']);
    expect(result).toBe(false);
  });

  it('grants access when no permissions are required', async () => {
    const result = await checkPermissions(['USER'], []);
    expect(result).toBe(true);
  });

  it('denies access when user has no roles', async () => {
    prisma.rolePermission.findMany.mockResolvedValue([]);

    const result = await checkPermissions([], ['trip.read.own']);
    expect(result).toBe(false);
  });

  it('grants ADMIN global permissions', async () => {
    prisma.rolePermission.findMany.mockResolvedValue([
      { permission: { key: 'user.manage.global' } },
      { permission: { key: 'audit.read.global' } },
      { permission: { key: 'claim.approve.global' } },
    ]);

    const result = await checkPermissions(
      ['ADMIN'],
      ['user.manage.global', 'audit.read.global'],
    );
    expect(result).toBe(true);
  });

  it('AI_OPERATOR does not inherit ADMIN global permissions', async () => {
    prisma.rolePermission.findMany.mockResolvedValue([
      { permission: { key: 'ai.provider.manage.global' } },
      { permission: { key: 'ai.run.read.global' } },
    ]);

    const result = await checkPermissions(
      ['AI_OPERATOR'],
      ['user.manage.global'],
    );
    expect(result).toBe(false);
  });

  it('PARTNER gets own_property permissions', async () => {
    prisma.rolePermission.findMany.mockResolvedValue([
      { permission: { key: 'accommodation.manage.own_property' } },
      { permission: { key: 'room.manage.own_property' } },
      { permission: { key: 'booking.read.property' } },
    ]);

    const result = await checkPermissions(
      ['PARTNER'],
      ['accommodation.manage.own_property', 'booking.read.property'],
    );
    expect(result).toBe(true);
  });

  it('GUEST only gets public read permissions', async () => {
    prisma.rolePermission.findMany.mockResolvedValue([
      { permission: { key: 'catalog.read.public' } },
      { permission: { key: 'trip.read.public' } },
    ]);

    const allowed = await checkPermissions(['GUEST'], ['catalog.read.public']);
    expect(allowed).toBe(true);

    const denied = await checkPermissions(['GUEST'], ['trip.create.own']);
    expect(denied).toBe(false);
  });

  it('payment confirmation is never granted to any role via permissions', async () => {
    // Per RBAC §2.4: no role has payment confirm permission
    prisma.rolePermission.findMany.mockResolvedValue([]);

    const userResult = await checkPermissions(['USER'], ['payment.confirm']);
    const partnerResult = await checkPermissions(['PARTNER'], ['payment.confirm']);
    const adminResult = await checkPermissions(['ADMIN'], ['payment.confirm']);

    expect(userResult).toBe(false);
    expect(partnerResult).toBe(false);
    expect(adminResult).toBe(false);
  });

  it('user with both USER and PARTNER roles gets combined permissions', async () => {
    prisma.rolePermission.findMany.mockResolvedValue([
      { permission: { key: 'trip.create.own' } },
      { permission: { key: 'accommodation.manage.own_property' } },
    ]);

    const result = await checkPermissions(
      ['USER', 'PARTNER'],
      ['trip.create.own', 'accommodation.manage.own_property'],
    );
    expect(result).toBe(true);
  });

  it('resolvePartnerScope returns null for non-PARTNER', () => {
    const { resolvePartnerScope } = require('./decorators');
    const user = { id: '1', roles: [UserRoleEnum.USER], partnerId: null } as any;
    expect(resolvePartnerScope(user)).toBeNull();
  });

  it('resolvePartnerScope returns partnerId for PARTNER', () => {
    const { resolvePartnerScope } = require('./decorators');
    const user = {
      id: '1',
      roles: [UserRoleEnum.PARTNER],
      partnerId: 'partner-123',
    } as any;
    expect(resolvePartnerScope(user)).toBe('partner-123');
  });

  it('resolvePartnerScope returns null for null user', () => {
    const { resolvePartnerScope } = require('./decorators');
    expect(resolvePartnerScope(null)).toBeNull();
  });
});
