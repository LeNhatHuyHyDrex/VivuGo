import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';


/**
 * Role hierarchy for portal management.
 *
 * - OWNER (business owner, 1-2 accounts) can grant/revoke any role including
 *   ADMIN and other OWNERs.
 * - ADMIN (operations manager) may only manage USER/PARTNER — never grant or
 *   touch ADMIN/OWNER, and never delete other admins.
 */
const OWNER_ASSIGNABLE: ReadonlySet<string> = new Set(["USER", "PARTNER", "ADMIN", "OWNER"]);
const ADMIN_ASSIGNABLE: ReadonlySet<string> = new Set(["USER", "PARTNER"]);
const PROTECTED_ROLES = new Set(['ADMIN', 'OWNER']);

const ASSIGNABLE_ROLES = ["USER", "PARTNER", "ADMIN", "OWNER"] as const;

export interface RoleDecision {
  role: (typeof ASSIGNABLE_ROLES)[number];
}

@Injectable()
export class AdminIdentityService {
  constructor(private readonly prisma: PrismaService) {}

  listAssignableRoles(callerRoles: string[]) {
    if (callerRoles.includes('OWNER')) return { roles: [...OWNER_ASSIGNABLE] };
    return { roles: [...ADMIN_ASSIGNABLE] };
  }

  async listUsers(q?: string) {
    const where = {
      deletedAt: null,
      ...(q
        ? {
            OR: [
              { email: { contains: q, mode: 'insensitive' as const } },
              { displayName: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const users = await this.prisma.user.findMany({
      where,
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        status: true,
        primaryRole: true,
        createdAt: true,
        lastLoginAt: true,
        roles: { select: { role: true, grantedAt: true, grantedBy: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return users;
  }

  async grantRole(
    callerRoles: string[],
    userId: string,
    role: 'USER' | 'PARTNER' | 'ADMIN' | 'OWNER',
    callerId: string,
  ) {
    this.assertCanAssign(callerRoles, role);
    const user = await this.findUser(userId);
    if (
      PROTECTED_ROLES.has(role) &&
      user.id === callerId &&
      callerRoles.includes('ADMIN') &&
      !callerRoles.includes('OWNER')
    ) {
      throw new ForbiddenException('Admin thường không thể tự nâng quyền mình lên ADMIN/OWNER.');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.userRoleAssignment.upsert({
        where: { userId_role: { userId: user.id, role } },
        update: {},
        create: { userId: user.id, role, grantedBy: callerId },
      });
      await tx.user.update({ where: { id: user.id }, data: { primaryRole: role } });
    });
    return { userId: user.id, role, granted: true };
  }

  async revokeRole(
    callerRoles: string[],
    userId: string,
    role: 'USER' | 'PARTNER' | 'ADMIN' | 'OWNER',
  ) {
    this.assertCanAssign(callerRoles, role);
    const user = await this.findUser(userId);
    const assignments = await this.prisma.userRoleAssignment.findMany({
      where: { userId: user.id },
    });
    if (assignments.length <= 1) {
      throw new BadRequestException('Không thể thu hồi vai trò cuối cùng của tài khoản.');
    }
    await this.prisma.userRoleAssignment.delete({
      where: { userId_role: { userId: user.id, role } },
    });
    if (user.primaryRole === role) {
      const next = assignments.filter((a) => a.role !== role)[0];
      await this.prisma.user.update({
        where: { id: user.id },
        data: { primaryRole: next.role },
      });
    }
    return { userId: user.id, role, revoked: true };
  }

  async setUserStatus(callerRoles: string[], userId: string, status: 'ACTIVE' | 'SUSPENDED') {
    if (!callerRoles.includes('OWNER')) {
      throw new ForbiddenException('Chỉ OWNER được khóa/mở khóa tài khoản.');
    }
    const user = await this.findUser(userId);
    await this.prisma.user.update({ where: { id: user.id }, data: { status } });
    return { userId: user.id, status };
  }

  private assertCanAssign(callerRoles: string[], role: string) {
    const allowed = callerRoles.includes('OWNER') ? OWNER_ASSIGNABLE : ADMIN_ASSIGNABLE;
    if (!allowed.has(role)) {
      throw new ForbiddenException(
        callerRoles.includes('OWNER')
          ? `Vai trò ${role} không hợp lệ.`
          : 'Admin thường chỉ được cấp/thu hồi vai trò USER hoặc PARTNER.',
      );
    }
  }

  private async findUser(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });
    if (!user) throw new NotFoundException('Không tìm thấy người dùng.');
    return user;
  }
}
