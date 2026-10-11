import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { TripService } from '../trips/trip.service';
import { TripModerationDto } from './admin.dto';

/** Moderation queue for trips shared to the community (they stay hidden until approved). */
@ApiTags('admin-trips')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('admin/trips')
export class AdminTripController {
  constructor(private readonly trips: TripService) {}

  @Get()
  @RequirePermissions('trip.moderate.global')
  async list(@Query('state') state?: string) {
    const allowed = ['PENDING', 'APPROVED', 'REJECTED', 'HIDDEN'] as const;
    const picked = allowed.find((value) => value === state) ?? 'PENDING';
    return { data: await this.trips.listForModeration(picked) };
  }

  @Post(':id/moderate')
  @RequirePermissions('trip.moderate.global')
  async moderate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: TripModerationDto
  ) {
    return { data: await this.trips.moderate(id, user.id, body.action) };
  }
}
