import { Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { ListNotificationsQueryDto } from './notification.dto';
import { NotificationService } from './notification.service';

/**
 * In-app notification inbox (API_CONTRACT §2.1).
 *
 * The inbox owner is always the verified bearer token; the user id is never taken from the query or
 * body, so one caller can only list or read their own notifications.
 */
@ApiTags('notifications')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('me/notifications')
export class NotificationController {
  constructor(private readonly notifications: NotificationService) {}

  @Get()
  @RequirePermissions('notification.read.own')
  async list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListNotificationsQueryDto) {
    return this.notifications.list(user.id, {
      limit: query.limit,
      cursor: query.cursor,
      unreadOnly: query.unread_only,
    });
  }

  @Post(':id/read')
  @RequirePermissions('notification.read.own')
  async markRead(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.notifications.markRead(user.id, id) };
  }
}
