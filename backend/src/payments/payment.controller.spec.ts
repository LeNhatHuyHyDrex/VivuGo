import { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';
import { BookingService } from '../booking/booking.service';
import { PaymentController } from './payment.controller';
import { PaymentService } from './payment.service';

describe('PaymentController', () => {
  it('normalizes the lowercase provider path and verifies the exact raw webhook body', () => {
    const bookings = new BookingService();
    const payments = new PaymentService({ get: (key: string) => key === 'PAYOS_CHECKSUM_KEY' ? 'secret' : 'mock' } as ConfigService, bookings);
    const controller = new PaymentController(payments);
    const booking = bookings.create({ userId: 'user-a', accommodationId: 'accommodation-demo-001', roomTypeId: 'room-demo-garden', checkIn: '2099-10-01', checkOut: '2099-10-03', adults: 2, children: 0, roomsCount: 1, guestName: 'A', guestEmail: 'a@example.com' }, 'booking-key').booking;
    const payment = payments.create({ bookingId: booking.id, userId: 'user-a', provider: 'PAYOS' }, 'payment-key');
    const raw = '{"code":"01","event_id":"evt-controller","order_code":"' + payment.providerOrderCode + '"}';
    const body = JSON.parse(raw) as Record<string, unknown>;
    const signature = createHmac('sha256', 'secret').update(raw).digest('hex');

    expect(controller.webhook({ rawBody: Buffer.from(raw) } as never, 'payos', signature, body)).toEqual({ status: 'ok' });
    expect(payments.get(payment.id).status).toBe('FAILED');
  });
});