import { Controller, Get, Headers, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { NotificationService } from './notification.service';

@Controller('me/notifications')
export class NotificationController {
  constructor(private readonly notifications: NotificationService) {}

  @Get()
  list(@Headers('x-user-id') userId = 'demo-user', @Query('limit', new ParseIntPipe({ optional: true })) limit?: number, @Query('cursor') cursor?: string) {
    return this.notifications.list(userId.trim() || 'demo-user', limit, cursor);
  }

  @Post(':id/read')
  markRead(@Headers('x-user-id') userId = 'demo-user', @Param('id') id: string) {
    return { data: this.notifications.markRead(userId.trim() || 'demo-user', id) };
  }
}
