import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { BadGatewayException, ServiceUnavailableException } from '@nestjs/common';
import { AuthService } from '../auth/auth.service';
import { FirebaseService } from '../auth/firebase.service';
import { recordAuditLog } from '../common/audit-log';
import { PrismaService } from '../database/prisma.service';

const ROLE_RANK: Record<string, number> = { USER: 0, PARTNER: 1, ADMIN: 2, OWNER: 3 };
const rankOf = (roles: string[]) => Math.max(0, ...roles.map((r) => ROLE_RANK[r] ?? 0));
const E164 = /^\+[1-9]\d{6,14}$/;
const PHONE_LOCAL = /^[0-9+()\-\s.]{8,20}$/;

export interface UpdateProfileInput {
  displayName?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
}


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
  constructor(
    private readonly prisma: PrismaService,
    private readonly firebase: FirebaseService,
    private readonly auth: AuthService,
  ) {}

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
    this.auth.invalidatePrincipal(user.id);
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
    this.auth.invalidatePrincipal(user.id);
    return { userId: user.id, role, revoked: true };
  }

  async setUserStatus(callerRoles: string[], userId: string, status: 'ACTIVE' | 'SUSPENDED') {
    if (!callerRoles.includes('OWNER')) {
      throw new ForbiddenException('Chỉ OWNER được khóa/mở khóa tài khoản.');
    }
    const user = await this.findUser(userId);
    await this.prisma.user.update({ where: { id: user.id }, data: { status } });
    this.auth.invalidatePrincipal(user.id);
    return { userId: user.id, status };
  }

  // ---- User detail & account customization -------------------------------

  async getUserDetail(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      include: {
        roles: { select: { role: true, grantedAt: true, grantedBy: true } },
        _count: { select: { trips: true, bookings: true, reviews: true } },
      },
    });
    if (!user) throw new NotFoundException('Không tìm thấy người dùng.');
    let auth: {
      available: boolean;
      providers: string[];
      hasPassword: boolean;
      emailVerified?: boolean;
      disabled?: boolean;
      lastSignInTime?: string | null;
    } = { available: false, providers: [], hasPassword: false };
    const client = this.firebase.getAuthClient();
    if (client && user.firebaseUid) {
      try {
        const fb = await client.getUser(user.firebaseUid);
        const providers: string[] = (fb.providerData ?? []).map((p: { providerId: string }) => p.providerId);
        auth = {
          available: true,
          providers,
          hasPassword: providers.includes('password'),
          emailVerified: fb.emailVerified,
          disabled: fb.disabled,
          lastSignInTime: fb.metadata?.lastSignInTime ?? null,
        };
      } catch {
        // Firebase account missing/unreachable: detail still renders from the DB.
      }
    }
    const { firebaseUid: _uid, ...safe } = user;
    return { ...safe, auth };
  }

  async updateProfile(callerRoles: string[], callerId: string, userId: string, input: UpdateProfileInput) {
    const user = await this.findUser(userId);
    await this.assertCanEdit(callerRoles, callerId, user.id);
    const data: UpdateProfileInput = {};
    if (input.displayName !== undefined) {
      const name = (input.displayName ?? '').trim();
      if (name.length < 1 || name.length > 80) {
        throw new BadRequestException('Tên hiển thị phải từ 1 đến 80 ký tự.');
      }
      data.displayName = name;
    }
    if (input.phone !== undefined) {
      const phone = (input.phone ?? '').trim();
      if (phone && !PHONE_LOCAL.test(phone)) throw new BadRequestException('Số điện thoại không hợp lệ.');
      data.phone = phone || null;
    }
    if (input.avatarUrl !== undefined) {
      const url = (input.avatarUrl ?? '').trim();
      if (url && !/^https?:\/\/\S+$/i.test(url)) {
        throw new BadRequestException('Ảnh đại diện phải là đường dẫn http(s).');
      }
      data.avatarUrl = url || null;
    }
    if (Object.keys(data).length === 0) throw new BadRequestException('Không có thay đổi nào để lưu.');

    if (data.phone) {
      const clash = await this.prisma.user.findFirst({ where: { phone: data.phone, NOT: { id: user.id } } });
      if (clash) throw new BadRequestException('Số điện thoại đã được dùng bởi tài khoản khác.');
    }
    const client = this.firebase.getAuthClient();
    if (client && user.firebaseUid) {
      const patch: Record<string, unknown> = {};
      if (data.displayName !== undefined) patch.displayName = data.displayName;
      if (data.avatarUrl !== undefined) patch.photoURL = data.avatarUrl;
      if (data.phone !== undefined && (data.phone === null || E164.test(data.phone))) patch.phoneNumber = data.phone;
      if (Object.keys(patch).length > 0) {
        try {
          await client.updateUser(user.firebaseUid, patch);
        } catch {
          throw new BadGatewayException('Không đồng bộ được thông tin sang Firebase. Kiểm tra lại số điện thoại (định dạng +84…).');
        }
      }
    }
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data,
      select: { id: true, displayName: true, phone: true, avatarUrl: true },
    });
    this.auth.invalidatePrincipal(user.id);
    await this.audit(callerRoles, callerId, 'user.profile.update', user.id, {
      displayName: user.displayName, phone: user.phone, avatarUrl: user.avatarUrl,
    }, updated);
    return updated;
  }

  async generatePasswordResetLink(callerRoles: string[], callerId: string, userId: string) {
    const user = await this.findUser(userId);
    await this.assertCanEdit(callerRoles, callerId, user.id);
    if (!user.email) throw new BadRequestException('Tài khoản chưa có email nên không thể đặt lại mật khẩu.');
    const client = this.requireFirebase();
    await this.assertHasPasswordProvider(client, user.firebaseUid);
    let link: string;
    try {
      link = await client.generatePasswordResetLink(user.email);
    } catch {
      throw new BadGatewayException('Không tạo được liên kết đặt lại mật khẩu.');
    }
    await this.audit(callerRoles, callerId, 'user.password.reset_link', user.id);
    return { email: user.email, link, emailSent: false };
  }

  async setPassword(callerRoles: string[], callerId: string, userId: string, password: string) {
    if (!callerRoles.includes('OWNER')) {
      throw new ForbiddenException('Chỉ Chủ hệ thống được đặt mật khẩu cho tài khoản.');
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      throw new BadRequestException('Mật khẩu phải từ 8 đến 128 ký tự.');
    }
    const user = await this.findUser(userId);
    const client = this.requireFirebase();
    await this.assertHasPasswordProvider(client, user.firebaseUid);
    try {
      await client.updateUser(user.firebaseUid, { password });
      await client.revokeRefreshTokens(user.firebaseUid);
    } catch {
      throw new BadGatewayException('Không đặt được mật khẩu mới.');
    }
    this.auth.invalidatePrincipal(user.id);
    await this.audit(callerRoles, callerId, 'user.password.set', user.id);
    return { userId: user.id, passwordSet: true };
  }

  async revokeSessions(callerRoles: string[], callerId: string, userId: string) {
    const user = await this.findUser(userId);
    await this.assertCanEdit(callerRoles, callerId, user.id);
    const client = this.requireFirebase();
    try {
      await client.revokeRefreshTokens(user.firebaseUid);
    } catch {
      throw new BadGatewayException('Không thu hồi được phiên đăng nhập.');
    }
    this.auth.invalidatePrincipal(user.id);
    await this.audit(callerRoles, callerId, 'user.sessions.revoke', user.id);
    return { userId: user.id, revoked: true };
  }

  /** A caller may edit themselves, or users below ADMIN; only OWNER edits ADMIN/OWNER accounts. */
  private async assertCanEdit(callerRoles: string[], callerId: string, targetId: string) {
    if (callerRoles.includes('OWNER') || targetId === callerId) return;
    const targetRoles = await this.prisma.userRoleAssignment.findMany({ where: { userId: targetId } });
    const targetRank = rankOf(targetRoles.map((r) => r.role));
    if (targetRank >= ROLE_RANK.ADMIN || targetRank > rankOf(callerRoles)) {
      throw new ForbiddenException('Bạn không có quyền chỉnh sửa tài khoản có vai trò cao hơn hoặc ngang quản trị.');
    }
  }

  private requireFirebase() {
    const client = this.firebase.getAuthClient();
    if (!client) throw new ServiceUnavailableException('Firebase chưa được cấu hình trên máy chủ.');
    return client;
  }

  private async assertHasPasswordProvider(client: any, firebaseUid: string) {
    let providers: string[];
    try {
      const fb = await client.getUser(firebaseUid);
      providers = (fb.providerData ?? []).map((p: { providerId: string }) => p.providerId);
    } catch {
      throw new NotFoundException('Không tìm thấy tài khoản Firebase tương ứng.');
    }
    if (!providers.includes('password')) {
      throw new BadRequestException('Tài khoản này đăng nhập bằng Google/nhà cung cấp khác, không có mật khẩu để đặt.');
    }
  }

  private async audit(callerRoles: string[], callerId: string, action: string, targetId: string, before?: unknown, after?: unknown) {
    try {
      await recordAuditLog(this.prisma, {
        actorId: callerId,
        actorRole: callerRoles.includes('OWNER') ? 'OWNER' : 'ADMIN',
        action,
        targetType: 'user',
        targetId,
        before,
        after,
      });
    } catch {
      // Audit failure must not undo a completed account change.
    }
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
