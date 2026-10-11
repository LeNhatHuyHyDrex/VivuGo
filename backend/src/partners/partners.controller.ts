import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { PartnerOnboardingService } from './partner-onboarding.service';

/** Web "Trở thành đối tác": any signed-in user can apply and follow the decision. */
@ApiTags('partner-application')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('me/partner-application')
export class PartnerApplicationController {
  constructor(private readonly onboarding: PartnerOnboardingService) {}

  @Get()
  @RequirePermissions('partner.apply.own')
  async mine(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.onboarding.myApplication(user.id) };
  }

  @Post()
  @RequirePermissions('partner.apply.own')
  async apply(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown) {
    return { data: await this.onboarding.apply(user.id, body) };
  }
}

/** Admin partner approvals (ADMIN/OWNER via `partner.approve.global`). */
@ApiTags('admin-partners')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('admin/partners')
export class AdminPartnerController {
  constructor(private readonly onboarding: PartnerOnboardingService) {}

  @Get()
  @RequirePermissions('partner.approve.global')
  async list(@Query('status') status?: string, @Query('q') q?: string) {
    return { data: await this.onboarding.listPartners(status || undefined, q?.trim() || undefined) };
  }

  @Post(':id/:action')
  @RequirePermissions('partner.approve.global')
  async decide(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('action') action: string,
    @Body() body: { reason?: string }
  ) {
    const map = { approve: 'APPROVE', reject: 'REJECT', suspend: 'SUSPEND', reinstate: 'REINSTATE' } as const;
    const picked = map[action as keyof typeof map];
    if (!picked) return { data: null };
    return { data: await this.onboarding.decidePartner(id, user.id, picked, body?.reason) };
  }
}

/** Admin listing approvals (ADMIN/OWNER via `accommodation.approve.global`). */
@ApiTags('admin-listings')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('admin/listings')
export class AdminListingController {
  constructor(private readonly onboarding: PartnerOnboardingService) {}

  @Get()
  @RequirePermissions('accommodation.approve.global')
  async list(@Query('status') status?: string, @Query('q') q?: string) {
    return { data: await this.onboarding.listListings(status || undefined, q?.trim() || undefined) };
  }

  @Get(':id')
  @RequirePermissions('accommodation.approve.global')
  async detail(@Param('id') id: string) {
    return { data: await this.onboarding.listingDetail(id) };
  }

  @Post(':id/:action')
  @RequirePermissions('accommodation.approve.global')
  async decide(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('action') action: string,
    @Body() body: { reason?: string }
  ) {
    const map = { approve: 'APPROVE', reject: 'REJECT', suspend: 'SUSPEND', reopen: 'REOPEN' } as const;
    const picked = map[action as keyof typeof map];
    if (!picked) return { data: null };
    return { data: await this.onboarding.decideListing(id, user.id, picked, body?.reason) };
  }
}
