import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AdminIdentityService } from './admin-identity.service';

describe('AdminIdentityService', () => {
  const buildPrismaMock = () => ({
    user: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    userRoleAssignment: {
      findMany: jest.fn(),
      upsert: jest.fn(),
      delete: jest.fn(),
    },
    $transaction: jest.fn((fn) => fn({
      userRoleAssignment: { upsert: jest.fn() },
      user: { update: jest.fn() },
    })),
  });

  const buildService = () => {
    const prisma = buildPrismaMock();
    const fbUser = { providerData: [{ providerId: 'password' }], metadata: {} };
    const fbClient = {
      getUser: jest.fn().mockResolvedValue(fbUser),
      updateUser: jest.fn().mockResolvedValue({}),
      revokeRefreshTokens: jest.fn().mockResolvedValue(undefined),
      generatePasswordResetLink: jest.fn().mockResolvedValue('https://reset.link/x'),
    };
    const firebase = { getAuthClient: jest.fn().mockReturnValue(fbClient) };
    const auth = { invalidatePrincipal: jest.fn() };
    return {
      prisma,
      fbClient,
      fbUser,
      firebase,
      auth,
      service: new AdminIdentityService(prisma as never, firebase as never, auth as never),
    };
  };

  const user = { id: 'u-1', primaryRole: 'USER', deletedAt: null };

  it('owner can assign any role including OWNER', async () => {
    const { prisma, service } = buildService();
    prisma.user.findFirst.mockResolvedValue(user);
    await service.grantRole(['OWNER'], 'u-1', 'OWNER', 'caller');
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it('admin cannot assign ADMIN or OWNER', async () => {
    const { service } = buildService();
    await expect(service.grantRole(['ADMIN'], 'u-1', 'ADMIN', 'caller')).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.grantRole(['ADMIN'], 'u-1', 'OWNER', 'caller')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('admin can assign USER and PARTNER', async () => {
    const { prisma, service } = buildService();
    prisma.user.findFirst.mockResolvedValue(user);
    await expect(service.grantRole(['ADMIN'], 'u-1', 'PARTNER', 'caller')).resolves.toMatchObject({
      granted: true,
    });
  });

  it('revoking the last role is rejected', async () => {
    const { prisma, service } = buildService();
    prisma.user.findFirst.mockResolvedValue(user);
    prisma.userRoleAssignment.findMany.mockResolvedValue([{ role: 'USER' }]);
    await expect(service.revokeRole(['OWNER'], 'u-1', 'USER')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('only owner may suspend accounts', async () => {
    const { service } = buildService();
    await expect(
      service.setUserStatus(['ADMIN'], 'u-1', 'SUSPENDED'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('unknown user surfaces NotFound', async () => {
    const { prisma, service } = buildService();
    prisma.user.findFirst.mockResolvedValue(null);
    await expect(service.grantRole(['OWNER'], 'missing', 'USER', 'caller')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('lists assignable roles per hierarchy', () => {
    const { service } = buildService();
    expect(service.listAssignableRoles(['OWNER']).roles).toContain('OWNER');
    expect(service.listAssignableRoles(['ADMIN']).roles).not.toContain('ADMIN');
  });

  describe('account customization', () => {
    const target = { id: 'u-1', firebaseUid: 'fb-1', email: 'a@b.vn', displayName: 'A', phone: null, avatarUrl: null };

    it('owner sets a password and sessions are revoked', async () => {
      const { prisma, fbClient, auth, service } = buildService();
      prisma.user.findFirst.mockResolvedValue(target);
      await expect(service.setPassword(['OWNER'], 'c', 'u-1', 'password123')).resolves.toMatchObject({ passwordSet: true });
      expect(fbClient.updateUser).toHaveBeenCalledWith('fb-1', { password: 'password123' });
      expect(fbClient.revokeRefreshTokens).toHaveBeenCalledWith('fb-1');
      expect(auth.invalidatePrincipal).toHaveBeenCalledWith('u-1');
    });

    it('admin cannot set passwords', async () => {
      const { service } = buildService();
      await expect(service.setPassword(['ADMIN'], 'c', 'u-1', 'password123')).rejects.toThrow(ForbiddenException);
    });

    it('rejects short passwords', async () => {
      const { service } = buildService();
      await expect(service.setPassword(['OWNER'], 'c', 'u-1', 'short')).rejects.toThrow(BadRequestException);
    });

    it('rejects password set for Google-only accounts', async () => {
      const { prisma, fbUser, service } = buildService();
      prisma.user.findFirst.mockResolvedValue(target);
      fbUser.providerData = [{ providerId: 'google.com' }];
      await expect(service.setPassword(['OWNER'], 'c', 'u-1', 'password123')).rejects.toThrow(BadRequestException);
    });

    it('admin cannot edit another admin or owner', async () => {
      const { prisma, service } = buildService();
      prisma.user.findFirst.mockResolvedValue(target);
      prisma.userRoleAssignment.findMany.mockResolvedValue([{ role: 'ADMIN' }]);
      await expect(service.updateProfile(['ADMIN'], 'c', 'u-1', { displayName: 'X' })).rejects.toThrow(ForbiddenException);
      await expect(service.revokeSessions(['ADMIN'], 'c', 'u-1')).rejects.toThrow(ForbiddenException);
      await expect(service.generatePasswordResetLink(['ADMIN'], 'c', 'u-1')).rejects.toThrow(ForbiddenException);
    });

    it('admin updates a normal user and syncs name to Firebase', async () => {
      const { prisma, fbClient, service } = buildService();
      prisma.user.findFirst.mockResolvedValue(target);
      prisma.userRoleAssignment.findMany.mockResolvedValue([{ role: 'USER' }]);
      prisma.user.update.mockResolvedValue({ id: 'u-1', displayName: 'Mới' });
      await service.updateProfile(['ADMIN'], 'c', 'u-1', { displayName: ' Mới ' });
      expect(fbClient.updateUser).toHaveBeenCalledWith('fb-1', { displayName: 'Mới' });
      expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: { displayName: 'Mới' } }));
    });

    it('validates profile input', async () => {
      const { prisma, service } = buildService();
      prisma.user.findFirst.mockResolvedValue(target);
      await expect(service.updateProfile(['OWNER'], 'c', 'u-1', { displayName: '  ' })).rejects.toThrow(BadRequestException);
      await expect(service.updateProfile(['OWNER'], 'c', 'u-1', { avatarUrl: 'javascript:x' })).rejects.toThrow(BadRequestException);
      await expect(service.updateProfile(['OWNER'], 'c', 'u-1', { phone: 'abc' })).rejects.toThrow(BadRequestException);
    });

    it('returns a password reset link', async () => {
      const { prisma, service } = buildService();
      prisma.user.findFirst.mockResolvedValue(target);
      await expect(service.generatePasswordResetLink(['OWNER'], 'c', 'u-1')).resolves.toMatchObject({ link: 'https://reset.link/x' });
    });
  });
});
