import { Controller, Post, UseGuards, Req, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { FirebaseAuthGuard, OptionalAuthGuard } from './firebase-auth.guard';
import { CurrentUser } from './decorators';
import { AuthenticatedUser } from './auth.types';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  /**
   * POST /v1/auth/session
   * Per RBAC §2.2: GUEST can create session (anyone with a valid Firebase token).
   * Returns the provisioned user profile.
   */
  @Post('session')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth()
  createSession(@CurrentUser() user: AuthenticatedUser) {
    return {
      data: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        roles: user.roles,
        status: user.status,
      },
    };
  }

  /**
   * GET /v1/auth/me
   * Returns the current authenticated user's profile.
   */
  @Get('me')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth()
  getMe(@CurrentUser() user: AuthenticatedUser) {
    return {
      data: {
        id: user.id,
        firebaseUid: user.firebaseUid,
        email: user.email,
        displayName: user.displayName,
        roles: user.roles,
        status: user.status,
        partnerId: user.partnerId,
      },
    };
  }
}
