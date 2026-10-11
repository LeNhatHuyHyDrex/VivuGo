import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { SiteFeedbackService } from './site-feedback.service';

/** Website-wide feedback: public read, authenticated write (one editable entry per user). */
@ApiTags('feedback')
@Controller()
export class SiteFeedbackController {
  constructor(private readonly feedback: SiteFeedbackService) {}

  @Get('feedback')
  async list(@Query('limit') limit?: string) {
    const parsed = limit === undefined ? undefined : Number(limit);
    return { data: await this.feedback.list(undefined, parsed === undefined || Number.isNaN(parsed) ? undefined : parsed) };
  }

  @Get('me/feedback')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('review.create.own')
  async mine(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.feedback.mine(user.id) };
  }

  @Post('feedback')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('review.create.own')
  async submit(@CurrentUser() user: AuthenticatedUser, @Body() body: { rating: number; body: string }) {
    return { data: await this.feedback.submit(user.id, { rating: body.rating, body: body.body }) };
  }
}
