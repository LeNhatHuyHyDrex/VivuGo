import { CanActivate, ExecutionContext, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthService } from './auth.service';
import { AuthenticatedUser, PERMISSIONS_METADATA_KEY } from './auth.types';

@Injectable()
export class FirebaseAuthGuard implements CanActivate {
  private readonly logger = new Logger(FirebaseAuthGuard.name);

  constructor(
    private readonly authService: AuthService,
    private readonly reflector: Reflector
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    if (request.user) return true;
    const authHeader = request.headers?.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or invalid authorization header');
    }

    if (!this.authService.isAuthConfigured()) {
      this.logger.warn(
        'Firebase Admin is not initialized (missing FIREBASE_PROJECT_ID or service-account file). Rejecting authenticated request.'
      );
      throw new UnauthorizedException('Authentication is not configured on the server');
    }

    const token = authHeader.slice(7);
    const user = await this.authService.verifyAndProvision(token);

    if (!user) {
      throw new UnauthorizedException('Invalid or expired token, or account suspended');
    }

    // Attach user to request for downstream guards and controllers
    request.user = user as AuthenticatedUser;
    return true;
  }
}

/**
 * Optional guard: allows unauthenticated access but still attaches user if token present.
 * Used for public endpoints that behave differently for authenticated users.
 */
@Injectable()
export class OptionalAuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers?.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7);
      const user = await this.authService.verifyAndProvision(token);
      if (user) {
        request.user = user as AuthenticatedUser;
      }
    }

    // Always allow — this is optional auth
    return true;
  }
}
