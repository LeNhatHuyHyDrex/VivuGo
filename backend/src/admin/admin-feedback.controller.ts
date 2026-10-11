import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { ReviewStatus } from '../reviews/review.types';
import { SiteFeedbackService } from '../reviews/site-feedback.service';
import { FeedbackModerationDto } from './admin.dto';

/** Hide/restore website feedback. Gated like stay-review moderation. */
@ApiTags('admin-feedback')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('admin/feedback')
export class AdminFeedbackController {
  constructor(private readonly feedback: SiteFeedbackService) {}

  @Get()
  @RequirePermissions('review.moderate.global')
  async list(@Query('status') status?: ReviewStatus, @Query('limit') limit?: string) {
    const parsed = limit === undefined ? undefined : Number(limit);
    return {
      data: await this.feedback.listForModeration(status, parsed === undefined || Number.isNaN(parsed) ? undefined : parsed),
    };
  }

  @Post(':id/moderate')
  @RequirePermissions('review.moderate.global')
  async moderate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: FeedbackModerationDto
  ) {
    return { data: await this.feedback.moderate(id, user.id, body.action, body.note) };
  }
}
