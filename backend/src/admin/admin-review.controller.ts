import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { ReviewService } from '../reviews/review.service';
import { ReviewStatus } from '../reviews/review.types';
import { ReviewModerationDto } from './admin.dto';

/**
 * Admin review moderation queue.
 *
 * Reads and decisions are gated on `review.moderate.global`, which RBAC §2.3 grants to ADMIN only
 * (hide/remove any review). Publishing is exposed through the same key because the queue cannot be
 * reviewed without it.
 */
@ApiTags('admin-reviews')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('admin/reviews')
export class AdminReviewController {
  constructor(private readonly reviews: ReviewService) {}

  @Get()
  @RequirePermissions('review.moderate.global')
  async list(@Query('status') status?: ReviewStatus, @Query('limit') limit?: string) {
    const parsed = limit === undefined ? undefined : Number(limit);
    return {
      data: await this.reviews.listForModeration(
        status,
        parsed === undefined || Number.isNaN(parsed) ? undefined : parsed
      ),
    };
  }

  @Post(':id/moderate')
  @RequirePermissions('review.moderate.global')
  async moderate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: ReviewModerationDto
  ) {
    return { data: await this.reviews.moderate(id, user.id, body.action, body.note) };
  }
}
