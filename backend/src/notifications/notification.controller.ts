import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { ListNotificationsQueryDto, RegisterPushTokenDto } from './notification.dto';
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
@Controller()
export class NotificationController {
  constructor(private readonly notifications: NotificationService) {}

  @Get('me/notifications')
  @RequirePermissions('notification.read.own')
  async list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListNotificationsQueryDto) {
    return this.notifications.list(user.id, {
      limit: query.limit,
      cursor: query.cursor,
      unreadOnly: query.unread_only,
    });
  }

  @Post('me/notifications/:id/read')
  @RequirePermissions('notification.read.own')
  async markRead(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.notifications.markRead(user.id, id) };
  }

  /** Registers this device for push (idempotent; the token moves to the latest signed-in user). */
  @Post('me/push-tokens')
  @HttpCode(204)
  @RequirePermissions('notification.read.own')
  async registerPushToken(@CurrentUser() user: AuthenticatedUser, @Body() body: RegisterPushTokenDto): Promise<void> {
    await this.notifications.registerPushToken(user.id, {
      token: body.token,
      platform: body.platform,
      deviceId: body.device_id,
    });
  }

  @Delete('me/push-tokens/:token')
  @HttpCode(204)
  @RequirePermissions('notification.read.own')
  async removePushToken(@CurrentUser() user: AuthenticatedUser, @Param('token') token: string): Promise<void> {
    await this.notifications.removePushToken(user.id, token);
  }
}
