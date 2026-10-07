import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { BookingService } from '../booking/booking.service';

/** Admin booking operations (AD-13). Read-only: the backend owns every booking transition. */
@ApiTags('admin-bookings')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('admin/bookings')
export class AdminBookingController {
  constructor(private readonly bookings: BookingService) {}

  @Get()
  @RequirePermissions('booking.read.global')
  async list() {
    return { data: await this.bookings.listAll() };
  }

  @Get(':id')
  @RequirePermissions('booking.read.global')
  async get(@Param('id') id: string) {
    return { data: await this.bookings.get(id) };
  }
}
