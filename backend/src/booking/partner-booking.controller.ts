import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { BookingService } from './booking.service';

/**
 * Partner booking inbox (PA-14 · PA-15). Read-only: the backend owns every booking transition,
 * and the list is filtered to bookings belonging to the authenticated partner's properties
 * (RBAC §3 — the partner filter is derived from the token and applied in the query).
 */
@ApiTags('partner-bookings')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('partner/bookings')
export class PartnerBookingController {
  constructor(private readonly bookings: BookingService) {}

  @Get()
  @RequirePermissions('booking.read.property')
  async list(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.bookings.listForPartner(user.id) };
  }

  @Get(':id')
  @RequirePermissions('booking.read.property')
  async get(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.bookings.getForPartner(id, user.id) };
  }
}
