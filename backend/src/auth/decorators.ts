import { SetMetadata, createParamDecorator, ExecutionContext } from '@nestjs/common';
import { PERMISSIONS_METADATA_KEY } from './auth.types';
import { AuthenticatedUser } from './auth.types';

/**
 * Decorator to require specific permissions on a route handler.
 * Usage: @RequirePermissions('booking.read.own', 'booking.create.own')
 */
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_METADATA_KEY, permissions);

/**
 * Parameter decorator to extract the authenticated user from the request.
 * Usage: @CurrentUser() user: AuthenticatedUser
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser | null => {
    const request = ctx.switchToHttp().getRequest();
    return request.user ?? null;
  },
);

/**
 * Helper to resolve partner scope per RBAC §3:
 * partner_id is NEVER taken from query/body/header — always from the authenticated user.
 * Returns null if the user is not a PARTNER.
 */
export function resolvePartnerScope(user: AuthenticatedUser | null): string | null {
  if (!user) return null;
  return user.partnerId;
}
