import { Body, Controller, Get, Headers, Param, Post, Query, UseGuards } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { ApiBearerAuth } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { BookingService } from './booking.service';

@Controller()
export class BookingController {
  constructor(private readonly bookingService: BookingService, private readonly prisma: PrismaService) {}

  @Get('accommodations/:accommodationId/room-types')
  async roomTypes(@Param('accommodationId') accommodationId: string) {
    const accommodation = await this.prisma.accommodation.findFirst({
      where: {
        id: accommodationId,
        status: 'ACTIVE',
        bookability: 'VIVUGO_BOOKABLE',
        verificationStatus: 'VERIFIED',
        freshness: 'FRESH',
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!accommodation) return { data: [] };
    const data = await this.prisma.roomType.findMany({
      where: { accommodationId, status: 'ACTIVE', deletedAt: null, accommodation: { status: 'ACTIVE', bookability: 'VIVUGO_BOOKABLE', verificationStatus: 'VERIFIED', freshness: 'FRESH', deletedAt: null } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true, description: true, maxOccupancy: true, maxAdults: true, maxChildren: true, bedConfig: true, basePriceMinor: true, currency: true, sizeSqm: true, amenities: true, totalUnits: true },
    });
    return {
      data: data.map((room) => ({
        ...room,
        basePriceMinor: Number(room.basePriceMinor),
        sizeSqm: room.sizeSqm === null ? null : Number(room.sizeSqm),
      })),
    };
  }

  @Get('accommodations/:roomTypeId/availability')
  async availability(
    @Param('roomTypeId') roomTypeId: string,
    @Query('check_in') checkIn: string,
    @Query('check_out') checkOut: string,
    @Query('rooms') rooms = '1'
  ) {
    return {
      data: await this.bookingService.availability(roomTypeId, checkIn, checkOut, Number(rooms)),
    };
  }

  @Post('bookings')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('booking.create.own')
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Headers('idempotency-key') key: string,
    @Body()
    body: {
      accommodation_id: string;
      room_type_id: string;
      check_in: string;
      check_out: string;
      adults: number;
      children?: number;
      rooms_count: number;
      guest_name: string;
      guest_email: string;
      special_request?: string;
    }
  ) {
    const result = await this.bookingService.create(
      {
        userId: user.id,
        accommodationId: body.accommodation_id,
        roomTypeId: body.room_type_id,
        checkIn: body.check_in,
        checkOut: body.check_out,
        adults: body.adults,
        children: body.children ?? 0,
        roomsCount: body.rooms_count,
        guestName: body.guest_name,
        guestEmail: body.guest_email,
        specialRequest: body.special_request,
      },
      key
    );
    return { data: result.booking };
  }

  @Get('bookings/:id')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('booking.read.own')
  async get(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.bookingService.get(id, user.id) };
  }

  @Get('bookings')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('booking.read.own')
  async list(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.bookingService.list(user.id) };
  }

  @Post('bookings/:id/pay')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('payment.create.own')
  async paid(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    await this.bookingService.get(id, user.id);
    return { data: await this.bookingService.markPaid(id) };
  }

  @Post('bookings/:id/confirm')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('booking.read.own')
  async confirm(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    await this.bookingService.get(id, user.id);
    return { data: await this.bookingService.confirm(id) };
  }

  @Post('bookings/:id/cancel')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('booking.cancel_request.own')
  async cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { reason: string }
  ) {
    return { data: await this.bookingService.requestCancel(id, user.id, body.reason) };
  }

  @Get('bookings/:id/timeline')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('booking.read.own')
  async timeline(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.bookingService.timeline(id, user.id) };
  }
}
