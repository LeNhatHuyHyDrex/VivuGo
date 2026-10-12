import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { FirebaseService } from './firebase.service';
import { AuthenticatedUser, DecodedFirebaseToken } from './auth.types';
import { Prisma, UserStatus, UserRoleEnum } from '@prisma/client';

/** Resolved principals are reused briefly so every authenticated request doesn't pay 3-4 DB round trips. */
const PRINCIPAL_TTL_MS = 30_000;
/** lastLoginAt is a coarse activity marker; writing it on every request was the slowest part of auth. */
const LOGIN_TOUCH_INTERVAL_MS = 10 * 60_000;

@Injectable()
export class AuthService {
  private readonly principals = new Map<string, { user: AuthenticatedUser; expiresAt: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly firebase: FirebaseService,
  ) {}

  isAuthConfigured(): boolean {
    return this.firebase.isInitialized();
  }

  async verifyAndProvision(idToken: string): Promise<AuthenticatedUser | null> {
    const decoded = await this.firebase.verifyToken(idToken);
    if (!decoded) return null;

    const cached = this.principals.get(decoded.uid);
    if (cached && cached.expiresAt > Date.now()) return cached.user;

    const user = await this.findOrCreate(decoded);
    if (user.status === UserStatus.SUSPENDED || user.status === UserStatus.DELETED) {
      return null;
    }

    const roles = await this.loadRoles(user.id);
    const partnerId = await this.resolvePartnerId(user.id, roles);

    const principal: AuthenticatedUser = {
      id: user.id,
      firebaseUid: user.firebaseUid,
      email: user.email,
      displayName: user.displayName,
      status: user.status,
      roles,
      partnerId,
    };
    this.principals.set(decoded.uid, { user: principal, expiresAt: Date.now() + PRINCIPAL_TTL_MS });
    return principal;
  }

  /** Drop cached principals after a role/status/partner change so it applies on the next request. */
  invalidatePrincipal(userId?: string): void {
    if (!userId) {
      this.principals.clear();
      return;
    }
    for (const [uid, entry] of this.principals) {
      if (entry.user.id === userId) this.principals.delete(uid);
    }
  }

  private async findOrCreate(decoded: DecodedFirebaseToken) {
    const existing = await this.prisma.user.findUnique({
      where: { firebaseUid: decoded.uid },
    });

    if (existing) {
      return this.refreshLogin(existing, decoded);
    }

    try {
      return await this.prisma.user.create({
        data: {
          firebaseUid: decoded.uid,
          email: decoded.email ?? null,
          displayName: decoded.name ?? null,
          avatarUrl: decoded.picture ?? null,
          status: UserStatus.ACTIVE,
          primaryRole: UserRoleEnum.USER,
          lastLoginAt: new Date(),
          roles: {
            create: { role: UserRoleEnum.USER },
          },
        },
      });
    } catch (error) {
      // Two concurrent first-login requests (popup flow + session observer)
      // can both pass findUnique; the loser re-reads the winner's row.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const raced = await this.prisma.user.findUnique({
          where: { firebaseUid: decoded.uid },
        });
        if (raced) return this.refreshLogin(raced, decoded);
      }
      throw error;
    }
  }

  private refreshLogin<T extends { id: string; email: string | null; displayName: string | null; avatarUrl: string | null; lastLoginAt?: Date | null }>(
    existing: T,
    decoded: DecodedFirebaseToken,
  ) {
    const needsProfileSync =
      (decoded.email && !existing.email) ||
      (decoded.name &&
        (!existing.displayName || existing.displayName === existing.email || existing.displayName === decoded.email)) ||
      (decoded.picture && !existing.avatarUrl);
    const recentlySeen =
      existing.lastLoginAt instanceof Date && Date.now() - existing.lastLoginAt.getTime() < LOGIN_TOUCH_INTERVAL_MS;
    if (!needsProfileSync && recentlySeen) return Promise.resolve(existing);

    return this.prisma.user.update({
      where: { id: existing.id },
      data: {
        lastLoginAt: new Date(),
        ...(decoded.email && !existing.email ? { email: decoded.email } : {}),
        ...(decoded.name &&
        (!existing.displayName || existing.displayName === existing.email || existing.displayName === decoded.email)
          ? { displayName: decoded.name }
          : {}),
        ...(decoded.picture && !existing.avatarUrl ? { avatarUrl: decoded.picture } : {}),
      },
    });
  }

  private async loadRoles(userId: string): Promise<UserRoleEnum[]> {
    const assignments = await this.prisma.userRoleAssignment.findMany({
      where: { userId },
      select: { role: true },
    });
    return assignments.map((a) => a.role);
  }

  /**
   * Per RBAC §3: partner_id is ALWAYS derived from DB, never from request body/query/header.
   */
  private async resolvePartnerId(
    userId: string,
    roles: UserRoleEnum[],
  ): Promise<string | null> {
    if (!roles.includes(UserRoleEnum.PARTNER)) return null;

    const profile = await this.prisma.partnerProfile.findUnique({
      where: { userId },
      select: { id: true, status: true },
    });

    // Only ACTIVE partner profiles grant partner scope
    if (!profile || profile.status !== 'ACTIVE') return null;
    return profile.id;
  }
}
