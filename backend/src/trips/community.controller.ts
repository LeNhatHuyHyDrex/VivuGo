import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CommunityService } from './community.service';

@Controller('community')
export class CommunityController {
  constructor(private readonly community: CommunityService) {}

  @Get('feed')
  feed(@Query('viewerId') viewerId = 'guest') { return { data: this.community.feed(viewerId) }; }

  @Get(':tripId')
  detail(@Param('tripId') tripId: string, @Query('viewerId') viewerId = 'guest') { return { data: this.community.detail(tripId, viewerId) }; }

  @Post(':tripId/like')
  like(@Param('tripId') tripId: string, @Body() body: { userId: string }) { return { data: this.community.like(tripId, body.userId) }; }

  @Post(':tripId/follow')
  follow(@Param('tripId') tripId: string, @Body() body: { userId: string }) { return { data: this.community.follow(tripId, body.userId) }; }

  @Post(':tripId/rate')
  rate(@Param('tripId') tripId: string, @Body() body: { userId: string; score: number }) { return { data: this.community.rate(tripId, body.userId, body.score) }; }

  @Post(':tripId/comments')
  comment(@Param('tripId') tripId: string, @Body() body: { authorId: string; body: string }) { return { data: this.community.addComment(tripId, body.authorId, body.body) }; }

  @Get(':tripId/comments')
  comments(@Param('tripId') tripId: string, @Query('viewerId') viewerId = 'guest') { return { data: this.community.listComments(tripId, viewerId) }; }

  @Post('reports')
  report(@Body() body: { reporterId: string; target: 'TRIP' | 'COMMENT' | 'REVIEW' | 'USER'; targetId: string; reason: string }) { return { data: this.community.report(body.reporterId, body.target, body.targetId, body.reason) }; }
}
