import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { Booking, BookingStatus, CreateBookingInput, AvailabilityResponse, AvailabilityDay, BookingStatusEvent, InventoryHold } from './booking.types';

type RoomSeed = { roomTypeId: string; accommodationId: string; totalUnits: number; priceMinor: number; status: 'OPEN' | 'CLOSED' | 'STOP_SELL' };
type CreateResult = { booking: Booking; replayed: boolean };

@Injectable()
export class BookingService {
  private readonly rooms = new Map<string, RoomSeed>();
  private readonly holds = new Map<string, InventoryHold>();
  private readonly bookings = new Map<string, Booking>();
  private readonly events: BookingStatusEvent[] = [];
  private readonly idempotency = new Map<string, { bodyHash: string; result: CreateResult; expiresAt: number }>();

  constructor() {
    this.rooms.set('room-demo-garden', { roomTypeId: 'room-demo-garden', accommodationId: 'accommodation-demo-001', totalUnits: 4, priceMinor: 1250000, status: 'OPEN' });
  }

  availability(roomTypeId: string, checkIn: string, checkOut: string, roomsRequested = 1): AvailabilityResponse {
    const room = this.getRoom(roomTypeId); const nights = this.nights(checkIn, checkOut); if (roomsRequested < 1) throw new ConflictException('At least one room is required.');
    const days: AvailabilityDay[] = []; for (let index = 0; index < nights; index += 1) { const date = this.addDays(checkIn, index); const bookedUnits = [...this.bookings.values()].filter((booking) => booking.roomTypeId === roomTypeId && ['PAID', 'CONFIRMED'].includes(booking.status) && booking.checkInDate <= date && booking.checkOutDate > date).reduce((sum, booking) => sum + booking.roomsCount, 0); const heldUnits = [...this.holds.values()].filter((hold) => hold.roomTypeId === roomTypeId && !hold.releasedAt && new Date(hold.expiresAt).getTime() > Date.now() && hold.stayDate === date).reduce((sum, hold) => sum + hold.units, 0); days.push({ stayDate: date, roomTypeId, totalUnits: room.totalUnits, bookedUnits, heldUnits, availableUnits: Math.max(0, room.totalUnits - bookedUnits - heldUnits), price: this.money(room.priceMinor), status: room.status }); }
    const available = days.every((day) => day.status === 'OPEN' && day.availableUnits >= roomsRequested); return { roomTypeId, checkIn, checkOut, nights, roomsRequested, days, available, subtotal: this.money(days.reduce((sum, day) => sum + day.price.amountMinor * roomsRequested, 0)), generatedAt: new Date().toISOString() };
  }

  availabilityForAccommodation(accommodationId: string, checkIn: string, checkOut: string, roomsRequested = 1): AvailabilityResponse {
    const room = [...this.rooms.values()].find((candidate) => candidate.accommodationId === accommodationId || candidate.roomTypeId === accommodationId);
    if (!room) throw new NotFoundException('Accommodation inventory not found.');
    return this.availability(room.roomTypeId, checkIn, checkOut, roomsRequested);
  }

  create(input: CreateBookingInput, idempotencyKey: string): CreateResult {
    if (!idempotencyKey.trim()) throw new ConflictException('Idempotency-Key is required.'); const bodyHash = createHash('sha256').update(JSON.stringify(input)).digest('hex'); const existing = this.idempotency.get(`${input.userId}:${idempotencyKey}`); if (existing && existing.expiresAt > Date.now()) { if (existing.bodyHash !== bodyHash) throw new ConflictException('Idempotency key was reused with a different body.'); return { ...existing.result, replayed: true }; }
    const quote = this.availability(input.roomTypeId, input.checkIn, input.checkOut, input.roomsCount); if (!quote.available) throw new ConflictException('Booking inventory is unavailable.'); const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString(); const booking: Booking = { id: randomUUID(), bookingCode: `VVG-${new Date().getUTCFullYear()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`, userId: input.userId, accommodationId: input.accommodationId, roomTypeId: input.roomTypeId, status: 'PENDING_PAYMENT', checkInDate: input.checkIn, checkOutDate: input.checkOut, nights: quote.nights, adults: input.adults, children: input.children, roomsCount: input.roomsCount, currency: 'VND', subtotalMinor: quote.subtotal.amountMinor, taxMinor: 0, feeMinor: 0, discountMinor: 0, totalMinor: quote.subtotal.amountMinor, guestName: input.guestName, guestEmail: input.guestEmail, specialRequest: input.specialRequest, pricingSnapshot: quote, expiresAt, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }; this.bookings.set(booking.id, booking); this.placeHolds(booking); this.record(booking, 'PENDING_PAYMENT', 'USER', input.userId, 'Booking created'); const result = { booking, replayed: false }; this.idempotency.set(`${input.userId}:${idempotencyKey}`, { bodyHash, result, expiresAt: Date.now() + 24 * 60 * 60_000 }); return result;
  }

  expirePending(now = new Date()): number { let count = 0; for (const booking of this.bookings.values()) if (booking.status === 'PENDING_PAYMENT' && new Date(booking.expiresAt) <= now) { this.transition(booking, 'EXPIRED', 'SYSTEM', undefined, 'Payment hold expired'); count += 1; } return count; }
  markPaid(id: string, actorId = 'payment-webhook'): Booking { const booking = this.get(id); this.transition(booking, 'PAID', 'WEBHOOK', actorId, 'Payment verified'); return booking; }
  confirm(id: string, actorId = 'system'): Booking { const booking = this.get(id); this.ensureCurrent(booking); if (booking.status !== 'PAID') throw new ConflictException('Only paid bookings can be confirmed.'); this.transition(booking, 'CONFIRMED', 'SYSTEM', actorId, 'Booking confirmed'); return booking; }
  complete(id: string, actorId = 'system'): Booking { const booking = this.get(id); if (actorId !== 'system' && booking.userId !== actorId) throw new NotFoundException('Booking not found.'); if (booking.status !== 'CONFIRMED') throw new ConflictException('Only confirmed bookings can be completed.'); this.transition(booking, 'COMPLETED', actorId === 'system' ? 'SYSTEM' : 'USER', actorId, 'Stay completed'); return booking; }
  requestCancel(id: string, userId: string, reason: string): Booking { const booking = this.get(id); if (booking.userId !== userId) throw new NotFoundException('Booking not found.'); if (!['PENDING_PAYMENT', 'PAID', 'CONFIRMED'].includes(booking.status)) throw new ConflictException('Booking cannot be cancelled in its current state.'); booking.cancelReason = reason.trim(); if (booking.status === 'PENDING_PAYMENT' || booking.status === 'PAID') this.transition(booking, 'CANCELLED', 'USER', userId, reason); else this.transition(booking, 'CANCEL_REQUESTED', 'USER', userId, reason); return booking; }
  get(id: string, userId?: string): Booking { const booking = this.bookings.get(id); if (!booking || (userId && booking.userId !== userId)) throw new NotFoundException('Booking not found.'); return booking; }
  timeline(id: string, userId?: string): readonly BookingStatusEvent[] { this.get(id, userId); return this.events.filter((event) => event.bookingId === id); }

  private placeHolds(booking: Booking): void { for (let index = 0; index < booking.nights; index += 1) { const date = this.addDays(booking.checkInDate, index); this.holds.set(randomUUID(), { id: randomUUID(), bookingId: booking.id, roomTypeId: booking.roomTypeId, stayDate: date, units: booking.roomsCount, expiresAt: booking.expiresAt, createdAt: new Date().toISOString() }); } }
  private ensureCurrent(booking: Booking): void { if (booking.status === 'PENDING_PAYMENT' && new Date(booking.expiresAt) <= new Date()) { this.transition(booking, 'EXPIRED', 'SYSTEM', undefined, 'Payment hold expired'); throw new ConflictException('Booking payment hold expired.'); } }
  private transition(booking: Booking, next: BookingStatus, actorType: BookingStatusEvent['actorType'], actorId: string | undefined, reason: string): void { const allowed: Record<BookingStatus, BookingStatus[]> = { PENDING_PAYMENT: ['PAID', 'EXPIRED', 'CANCELLED'], PAID: ['CONFIRMED', 'CANCELLED'], CONFIRMED: ['COMPLETED', 'CANCEL_REQUESTED', 'CANCELLED'], COMPLETED: [], EXPIRED: [], PAYMENT_FAILED: [], CANCEL_REQUESTED: ['CANCELLED'], CANCELLED: [], }; if (!allowed[booking.status].includes(next)) throw new ConflictException(`Invalid booking transition ${booking.status} -> ${next}.`); const from = booking.status; booking.status = next; booking.updatedAt = new Date().toISOString(); if (next === 'CONFIRMED') booking.confirmedAt = booking.updatedAt; if (next === 'COMPLETED') booking.completedAt = booking.updatedAt; if (next === 'CANCELLED') booking.cancelledAt = booking.updatedAt; if (['CONFIRMED', 'CANCELLED', 'EXPIRED'].includes(next)) this.releaseHolds(booking.id); this.record(booking, next, actorType, actorId, reason, from); }
  private releaseHolds(bookingId: string): void { for (const hold of this.holds.values()) if (hold.bookingId === bookingId && !hold.releasedAt) hold.releasedAt = new Date().toISOString(); }
  private record(booking: Booking, toStatus: BookingStatus, actorType: BookingStatusEvent['actorType'], actorId?: string, reason?: string, fromStatus?: BookingStatus): void { this.events.push({ id: randomUUID(), bookingId: booking.id, fromStatus, toStatus, actorType, actorId, reason, occurredAt: new Date().toISOString() }); }
  private getRoom(id: string): RoomSeed { const room = this.rooms.get(id); if (!room) throw new NotFoundException('Room type not found.'); return room; }
  private nights(checkIn: string, checkOut: string): number { const start = Date.parse(`${checkIn}T00:00:00Z`); const end = Date.parse(`${checkOut}T00:00:00Z`); const nights = (end - start) / 86_400_000; if (!/^\d{4}-\d{2}-\d{2}$/.test(checkIn) || !/^\d{4}-\d{2}-\d{2}$/.test(checkOut) || !Number.isInteger(nights) || nights <= 0 || nights > 30) throw new ConflictException('Invalid stay date range.'); return nights; }
  private addDays(date: string, days: number): string { const value = new Date(`${date}T00:00:00Z`); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10); }
  private money(amountMinor: number) { return { amountMinor, currency: 'VND' as const, formatted: new Intl.NumberFormat('vi-VN').format(amountMinor) + ' VND' }; }
}
