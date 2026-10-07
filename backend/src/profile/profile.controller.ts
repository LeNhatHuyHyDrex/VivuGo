import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { ProfileService } from './profile.service';

/**
 * Account & settings (API_CONTRACT §2.1).
 *
 * The acting user always comes from the verified bearer token; the account id is never accepted
 * from the body or query, so one caller can only ever read/write their own profile.
 */
@ApiTags('me')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('me')
export class ProfileController {
  constructor(private readonly profile: ProfileService) {}

  @Get()
  @RequirePermissions('me.read.own')
  async getProfile(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.profile.getProfile(user.id) };
  }

  @Patch()
  @RequirePermissions('me.update.own')
  async updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: { display_name?: string | null; avatar_url?: string | null; locale?: string; timezone?: string }
  ) {
    return {
      data: await this.profile.updateProfile(user.id, {
        displayName: body.display_name,
        avatarUrl: body.avatar_url,
        locale: body.locale,
        timezone: body.timezone,
      }),
    };
  }

  @Get('preferences')
  @RequirePermissions('me.read.own')
  async getPreferences(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.profile.getPreferences(user.id) };
  }

  @Patch('preferences')
  @RequirePermissions('me.preferences.update.own')
  async updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      travel_styles?: string[];
      budget_level?: string | null;
      dietary?: string[];
      preferred_transport?: string[];
      notify_email?: boolean;
      notify_push?: boolean;
    }
  ) {
    return {
      data: await this.profile.updatePreferences(user.id, {
        travelStyles: body.travel_styles,
        budgetLevel: body.budget_level,
        dietary: body.dietary,
        preferredTransport: body.preferred_transport,
        notifyEmail: body.notify_email,
        notifyPush: body.notify_push,
      }),
    };
  }
}
