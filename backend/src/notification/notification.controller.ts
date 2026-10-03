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
  constructor(private readonly notificationService: NotificationService) {}
  @Get() async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page', new ParseIntPipe({ optional: true })) page?: number,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number
  ) {
    return { data: await this.notificationService.listForUser(user.id, page, limit) };
  }
  @Post(':id/read') async markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string
  ) {
    return { data: await this.notificationService.markRead(user.id, id) };
  }
}
