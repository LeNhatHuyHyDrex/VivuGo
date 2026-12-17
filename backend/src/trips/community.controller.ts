import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { CommunityService } from './community.service';

@Controller('community')
export class CommunityController {
  constructor(private readonly community: CommunityService) {}

  @Get('feed')
  async feed(@Query('viewerId') viewerId = 'guest') {
    return { data: await this.community.feed(viewerId) };
  }

  // Declared before ':tripId' so it is not read as a trip id.
  @Get('my-ratings')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('review.create.own')
  async myRatings(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.community.myRatings(user.id) };
  }

  @Get(':tripId')
  async detail(@Param('tripId') tripId: string, @Query('viewerId') viewerId = 'guest') {
    return { data: await this.community.detail(tripId, viewerId) };
  }

  @Post(':tripId/like')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('trip.like.own')
  async like(@CurrentUser() user: AuthenticatedUser, @Param('tripId') tripId: string) {
    return { data: await this.community.like(tripId, user.id) };
  }

  @Post(':tripId/follow')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('follow.manage.own')
  async follow(@CurrentUser() user: AuthenticatedUser, @Param('tripId') tripId: string) {
    return { data: await this.community.follow(tripId, user.id) };
  }

  @Post(':tripId/rate')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('review.create.own')
  async rate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId') tripId: string,
    @Body() body: { score: number }
  ) {
    return { data: await this.community.rate(tripId, user.id, body.score) };
  }

  @Post(':tripId/comments')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('comment.create.own')
  async comment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId') tripId: string,
    @Body() body: { body: string }
  ) {
    return { data: await this.community.addComment(tripId, user.id, body.body) };
  }

  @Get(':tripId/comments')
  async comments(@Param('tripId') tripId: string, @Query('viewerId') viewerId = 'guest') {
    return { data: await this.community.listComments(tripId, viewerId) };
  }

  @Post('reports')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('report.create.own')
  async report(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      target: 'TRIP' | 'COMMENT' | 'REVIEW' | 'USER';
      targetId: string;
      reason: string;
    }
  ) {
    return {
      data: await this.community.report(user.id, body.target, body.targetId, body.reason),
    };
  }
}
