import { Controller, Get, Param, ParseIntPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { NotificationService } from './notification.service';
@ApiTags('notifications')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('me/notifications')
export class NotificationController {
  constructor(private readonly notifications: NotificationService) {}
  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query('limit', new ParseIntPipe({ optional: true })) limit?: number, @Query('cursor') cursor?: string) { return this.notifications.list(user.id, limit, cursor); }
  @Post(':id/read')
  async markRead(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) { return { data: await this.notifications.markRead(user.id, id) }; }
}
