import {
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../database/prisma.service';
import { AuthenticatedUser, PERMISSIONS_METADATA_KEY } from './auth.types';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_METADATA_KEY,
      [context.getHandler(), context.getClass()],
    );

    // No permissions required → public endpoint
    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user as AuthenticatedUser | undefined;

    if (!user) {
      // Per RBAC §3.5: return 404 instead of 403 to avoid leaking resource existence
      throw new NotFoundException();
    }

    const hasPermission = await this.checkPermissions(user.roles, requiredPermissions);

    if (!hasPermission) {
      // Per RBAC §3.5: 404 not 403
      throw new NotFoundException();
    }

    return true;
  }

  private async checkPermissions(
    userRoles: string[],
    required: string[],
  ): Promise<boolean> {
    if (required.length === 0) return true;

    // Fetch all permissions assigned to any of the user's roles
    const rolePermissions = await this.prisma.rolePermission.findMany({
      where: {
        role: { in: userRoles as any },
      },
      include: { permission: true },
    });

    const grantedKeys = new Set(rolePermissions.map((rp) => rp.permission.key));

    // User must have ALL required permissions
    return required.every((perm) => grantedKeys.has(perm));
  }
}
