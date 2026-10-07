import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { ClaimService } from '../claims/claim.service';
import { ClaimDecisionDto } from './admin.dto';

/**
 * Admin claim review queue (AD-10).
 *
 * The queue is gated on `claim.approve.global` because `docs/api/RBAC_MATRIX.md` §4 defines no
 * dedicated `claim.read.global` key while §2.5 grants ADMIN the right to read every claim. This
 * mirrors the existing `WeatherAdminController`, which reads configuration under the manage key.
 */
@ApiTags('admin-claims')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('admin/claims')
export class AdminClaimController {
  constructor(private readonly claims: ClaimService) {}

  @Get()
  @RequirePermissions('claim.approve.global')
  async list() {
    return { data: await this.claims.listAll() };
  }

  @Post(':id/approve')
  @RequirePermissions('claim.approve.global')
  async approve(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: ClaimDecisionDto
  ) {
    return { data: await this.claims.review(id, user.id, 'APPROVED', body.reason) };
  }

  @Post(':id/reject')
  @RequirePermissions('claim.reject.global')
  async reject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: ClaimDecisionDto
  ) {
    return { data: await this.claims.review(id, user.id, 'REJECTED', body.reason) };
  }

  @Post(':id/request-info')
  @RequirePermissions('claim.request_info.global')
  async requestInfo(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: ClaimDecisionDto
  ) {
    return { data: await this.claims.requestInfo(id, user.id, body.reason ?? '') };
  }
}
