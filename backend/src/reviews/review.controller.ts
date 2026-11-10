import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { ReviewService } from './review.service';
import { ReviewTargetType } from './review.types';

const TARGET_TYPES: ReviewTargetType[] = ['PLACE', 'RESTAURANT', 'ACCOMMODATION'];

function parseTargetType(raw: unknown): ReviewTargetType {
  const value = typeof raw === 'string' ? raw.toUpperCase() : '';
  if (!(TARGET_TYPES as string[]).includes(value))
    throw new BadRequestException('target_type must be PLACE, RESTAURANT or ACCOMMODATION.');
  return value as ReviewTargetType;
}

function parseLimit(limit?: string): number | undefined {
  const parsed = limit === undefined ? undefined : Number(limit);
  return parsed === undefined || Number.isNaN(parsed) ? undefined : parsed;
}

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

  /** Public published reviews for any target: `GET /v1/reviews?target_type=PLACE&target_id=<uuid|slug>`. */
  @Get('reviews')
  async listForTarget(
    @Query('target_type') targetType?: string,
    @Query('target_id') targetId?: string,
    @Query('limit') limit?: string
  ) {
    if (!targetId) throw new BadRequestException('target_id is required.');
    return this.reviews.listForTarget(parseTargetType(targetType), targetId, parseLimit(limit));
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

  @Get(['reviews/me', 'reviews/user'])
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('review.create.own')
  async mine(@CurrentUser() user: AuthenticatedUser, @Query('limit') limit?: string) {
    return { data: await this.reviews.listMine(user.id, parseLimit(limit)) };
  }

  @Post('reviews')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('review.create.own')
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      booking_id?: string;
      target_type?: string;
      target_id?: string;
      rating: number;
      title?: string;
      body?: string;
    }
  ) {
    if (!body.booking_id && (body.target_type || body.target_id)) {
      return {
        data: await this.reviews.createForTarget(user.id, {
          targetType: parseTargetType(body.target_type),
          targetId: body.target_id as string,
          rating: body.rating,
          title: body.title,
          body: body.body,
        }),
      };
    }
    if (!body.booking_id)
      throw new BadRequestException('Provide booking_id, or target_type and target_id.');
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
