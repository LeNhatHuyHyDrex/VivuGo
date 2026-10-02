import { ConflictException } from '@nestjs/common';
import { BookingService } from './booking.service';

describe('BookingService', () => {
  let service: BookingService;
  beforeEach(() => { service = new BookingService(); });

  const input = { userId: 'user-a', accommodationId: 'accommodation-demo-001', roomTypeId: 'room-demo-garden', checkIn: '2099-10-01', checkOut: '2099-10-03', adults: 2, children: 0, roomsCount: 1, guestName: 'Nguyen Van A', guestEmail: 'a@example.com' };

  it('calculates availability and money in minor VND units', () => {
    const result = service.availability(input.roomTypeId, input.checkIn, input.checkOut, 1);
    expect(result.nights).toBe(2);
    expect(result.available).toBe(true);
    expect(result.subtotal.amountMinor).toBe(2500000);
    expect(result.subtotal.formatted).toBe('2.500.000 VND');
  });

  it('resolves contract availability requests by accommodation id', () => {
    expect(service.availabilityForAccommodation('accommodation-demo-001', input.checkIn, input.checkOut).roomTypeId).toBe('room-demo-garden');
  });

  it('creates an expiring payment booking and timeline event', () => {
    const result = service.create(input, 'key-1');
    expect(result.booking.status).toBe('PENDING_PAYMENT');
    expect(result.booking.nights).toBe(2);
    expect(result.booking.bookingCode).toMatch(/^VVG-20\d{2}-[A-Z0-9]{6}$/);
    expect(service.timeline(result.booking.id, 'user-a')).toHaveLength(1);
  });

  it('replays the same idempotency key and rejects a changed body', () => {
    const first = service.create(input, 'key-1');
    const second = service.create(input, 'key-1');
    expect(second.replayed).toBe(true);
    expect(second.booking.id).toBe(first.booking.id);
    expect(() => service.create({ ...input, roomsCount: 2 }, 'key-1')).toThrow('reused with a different body');
  });

  it('supports paid, confirmed, completed transitions and blocks invalid transition', () => {
    const booking = service.create(input, 'key-1').booking;
    service.markPaid(booking.id);
    service.confirm(booking.id);
    expect(service.complete(booking.id).status).toBe('COMPLETED');
    expect(() => service.confirm(booking.id)).toThrow(ConflictException);
  });

  it('rejects oversubscription while payment holds are active', () => {
    service.create({ ...input, userId: 'user-a', roomsCount: 2 }, 'key-1');
    service.create({ ...input, userId: 'user-b', roomsCount: 2 }, 'key-2');
    expect(() => service.create({ ...input, userId: 'user-c', roomsCount: 1 }, 'key-3')).toThrow('inventory is unavailable');
  });

  it('checks ownership before cancellation and supports cancel request', () => {
    const booking = service.create(input, 'key-1').booking;
    expect(() => service.requestCancel(booking.id, 'user-b', 'wrong user')).toThrow('Booking not found');
    expect(service.requestCancel(booking.id, 'user-a', 'Changed plan').status).toBe('CANCELLED');
  });

  it('checks ownership before user confirms completion', () => {
    const booking = service.create(input, 'key-1').booking;
    service.markPaid(booking.id);
    service.confirm(booking.id);
    expect(() => service.complete(booking.id, 'user-b')).toThrow('Booking not found');
    expect(service.complete(booking.id, 'user-a').status).toBe('COMPLETED');
  });
});
