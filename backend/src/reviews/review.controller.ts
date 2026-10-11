import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { ReviewService } from './review.service';

/**
 * Reviews & ratings (API_CONTRACT §2.3).
 *
 * Public reads (`GET /v1/accommodations/:id/reviews`) stay open so the catalog can render
 * social proof; every write and the eligibility probe are permission-gated and resolve the actor
 * from the verified bearer token, never from a client-supplied user id.
 */
@ApiTags('reviews')
@Controller()
export class ReviewController {
  constructor(private readonly reviews: ReviewService) {}

  @Get('accommodations/:id/reviews')
  async listForAccommodation(
    @Param('id') id: string,
    @Query('limit') limit?: string
  ) {
    const parsed = limit === undefined ? undefined : Number(limit);
    return {
      data: await this.reviews.listForAccommodation(
        id,
        parsed === undefined || Number.isNaN(parsed) ? undefined : parsed
      ),
    };
  }

  @Get('reviews/recent')
  async recent(@Query('limit') limit?: string) {
    const parsed = limit === undefined ? undefined : Number(limit);
    return { data: await this.reviews.listRecent(parsed === undefined || Number.isNaN(parsed) ? undefined : parsed) };
  }

  @Get('me/reviews/eligibility')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('review.create.own')
  async eligibility(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.reviews.eligibility(user.id) };
  }

  @Post('reviews')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('review.create.own')
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { booking_id: string; rating: number; title?: string; body?: string }
  ) {
    return {
      data: await this.reviews.create(user.id, {
        bookingId: body.booking_id,
        rating: body.rating,
        title: body.title,
        body: body.body,
      }),
    };
  }

  @Patch('reviews/:id')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('review.update.own')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { rating?: number; title?: string; body?: string }
  ) {
    return {
      data: await this.reviews.updateOwn(user.id, id, {
        rating: body.rating,
        title: body.title,
        body: body.body,
      }),
    };
  }
}
