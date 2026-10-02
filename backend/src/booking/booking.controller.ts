import { Body, Controller, Get, Headers, Param, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { BookingService } from './booking.service';

@Controller()
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}
  @Get('accommodations/:roomTypeId/availability') availability(@Param('roomTypeId') roomTypeId: string, @Query('check_in') checkIn: string, @Query('check_out') checkOut: string, @Query('rooms') rooms = '1') { return { data: this.bookingService.availability(roomTypeId, checkIn, checkOut, Number(rooms)) }; }
  @Post('bookings') create(@Req() req: Request, @Headers('idempotency-key') key: string, @Body() body: { accommodation_id: string; room_type_id: string; check_in_date?: string; check_out_date?: string; check_in?: string; check_out?: string; adults: number; children?: number; rooms_count: number; guest?: { name: string; email: string; phone?: string }; guest_name?: string; guest_email?: string; special_request?: string }) { const guest = body.guest ?? { name: body.guest_name ?? '', email: body.guest_email ?? '' }; return { data: this.bookingService.create({ userId: this.userId(req), accommodationId: body.accommodation_id, roomTypeId: body.room_type_id, checkIn: body.check_in_date ?? body.check_in ?? '', checkOut: body.check_out_date ?? body.check_out ?? '', adults: body.adults, children: body.children ?? 0, roomsCount: body.rooms_count, guestName: guest.name, guestEmail: guest.email, specialRequest: body.special_request }, key).booking }; }
  @Get('bookings/:id') get(@Req() req: Request, @Param('id') id: string) { return { data: this.bookingService.get(id, this.userId(req)) }; }
  @Post('bookings/:id/pay') paid(@Param('id') id: string) { return { data: this.bookingService.markPaid(id) }; }
  @Post('bookings/:id/confirm') confirm(@Param('id') id: string) { return { data: this.bookingService.confirm(id) }; }
  @Post('bookings/:id/cancel') cancel(@Req() req: Request, @Param('id') id: string, @Body() body: { reason: string }) { return { data: this.bookingService.requestCancel(id, this.userId(req), body.reason) }; }
  @Get('bookings/:id/timeline') timeline(@Req() req: Request, @Param('id') id: string) { return { data: this.bookingService.timeline(id, this.userId(req)) }; }
  private userId(req: Request): string { return (req.headers['x-user-id'] as string | undefined)?.trim() || 'demo-user'; }
}
