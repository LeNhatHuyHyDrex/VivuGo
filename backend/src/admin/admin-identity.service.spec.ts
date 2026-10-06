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
    return { prisma, service: new AdminIdentityService(prisma as never) };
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
});
