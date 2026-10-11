import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { FirebaseService } from './firebase.service';
import { AuthenticatedUser, DecodedFirebaseToken } from './auth.types';
import { Prisma, UserStatus, UserRoleEnum } from '@prisma/client';

@Injectable()
export class AuthService {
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

    const user = await this.findOrCreate(decoded);
    if (user.status === UserStatus.SUSPENDED || user.status === UserStatus.DELETED) {
      return null;
    }

    const roles = await this.loadRoles(user.id);
    const partnerId = await this.resolvePartnerId(user.id, roles);

    return {
      id: user.id,
      firebaseUid: user.firebaseUid,
      email: user.email,
      displayName: user.displayName,
      status: user.status,
      roles,
      partnerId,
    };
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

  private refreshLogin(
    existing: { id: string; email: string | null; displayName: string | null; avatarUrl: string | null },
    decoded: DecodedFirebaseToken,
  ) {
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
