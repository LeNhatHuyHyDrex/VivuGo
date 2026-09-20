import { NotFoundException } from '@nestjs/common';
import { RolesGuard } from './roles.guard';
import { PERMISSIONS_METADATA_KEY } from './auth.types';

const executionContext = (user?: unknown) => ({
  getHandler: jest.fn(),
  getClass: jest.fn(),
  switchToHttp: () => ({ getRequest: () => ({ user }) }),
});

describe('RolesGuard', () => {
  const reflector = { getAllAndOverride: jest.fn() };
  const prisma = { rolePermission: { findMany: jest.fn() } };

  beforeEach(() => jest.clearAllMocks());

  it('allows public routes without permission metadata', async () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    const guard = new RolesGuard(reflector as never, prisma as never);

    await expect(guard.canActivate(executionContext() as never)).resolves.toBe(true);
    expect(prisma.rolePermission.findMany).not.toHaveBeenCalled();
  });

  it('returns 404 when a protected route has no authenticated user', async () => {
    reflector.getAllAndOverride.mockReturnValue(['booking.read.own']);
    const guard = new RolesGuard(reflector as never, prisma as never);

    await expect(guard.canActivate(executionContext() as never)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('requires every declared permission and returns 404 on denial', async () => {
    reflector.getAllAndOverride.mockReturnValue(['booking.read.own', 'booking.cancel.own']);
    prisma.rolePermission.findMany.mockResolvedValue([{ permission: { key: 'booking.read.own' } }]);
    const guard = new RolesGuard(reflector as never, prisma as never);

    await expect(
      guard.canActivate(executionContext({ roles: ['GUEST'] }) as never),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(
      PERMISSIONS_METADATA_KEY,
      expect.any(Array),
    );
  });

  it('allows a user with all required permissions', async () => {
    reflector.getAllAndOverride.mockReturnValue(['booking.read.own', 'booking.cancel.own']);
    prisma.rolePermission.findMany.mockResolvedValue([
      { permission: { key: 'booking.read.own' } },
      { permission: { key: 'booking.cancel.own' } },
    ]);
    const guard = new RolesGuard(reflector as never, prisma as never);

    await expect(
      guard.canActivate(executionContext({ roles: ['GUEST'] }) as never),
    ).resolves.toBe(true);
  });
});
