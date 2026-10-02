import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto';
import { BookingService } from '../booking/booking.service';
import { Payment, PaymentProvider, PaymentStatus, PaymentWebhook, WebhookEvent } from './payment.types';

type CreatePaymentInput = { bookingId: string; userId: string; provider?: PaymentProvider };

@Injectable()
export class PaymentService {
  private readonly payments = new Map<string, Payment>();
  private readonly events = new Map<string, WebhookEvent>();
  private readonly checksumKey: string;
  private readonly environment: string;

  constructor(private readonly config: ConfigService, private readonly bookings: BookingService) {
    this.checksumKey = this.config.get<string>('PAYOS_CHECKSUM_KEY') ?? '';
    this.environment = this.config.get<string>('PAYMENT_ENVIRONMENT') ?? 'production';
  }

  create(input: CreatePaymentInput, idempotencyKey: string): Payment {
    if (!idempotencyKey.trim()) throw new BadRequestException('Idempotency-Key is required.');
    const booking = this.bookings.get(input.bookingId, input.userId);
    if (booking.status !== 'PENDING_PAYMENT') throw new ConflictException('Booking is not awaiting payment.');
    const prior = [...this.payments.values()].find((payment) => payment.bookingId === booking.id && payment.status === 'PENDING');
    if (prior) return prior;
    const provider = input.provider ?? 'MOCK';
    if (provider === 'MOCK' && this.environment !== 'mock') throw new ConflictException('Mock payment is disabled outside PAYMENT_ENVIRONMENT=mock.');
    if (provider === 'PAYOS' && !this.checksumKey) throw new ConflictException('Payment provider is not configured.');
    const payment: Payment = { id: randomUUID(), bookingId: booking.id, provider, status: 'PENDING', amountMinor: booking.totalMinor, currency: 'VND', providerOrderCode: this.orderCode(), checkoutUrl: provider === 'MOCK' ? undefined : undefined, qrPayload: provider === 'MOCK' ? `VIVUGO|${booking.bookingCode}|${booking.totalMinor}` : undefined, expiresAt: booking.expiresAt, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    this.payments.set(payment.id, payment); return payment;
  }

  get(id: string, userId?: string): Payment { const payment = this.payments.get(id); if (!payment) throw new NotFoundException('Payment not found.'); if (userId) this.bookings.get(payment.bookingId, userId); return payment; }

  simulateSuccess(id: string, userId: string): Payment { if (this.environment !== 'mock') throw new ConflictException('Mock payment is disabled outside PAYMENT_ENVIRONMENT=mock.'); const payment = this.get(id, userId); if (payment.status !== 'PENDING') throw new ConflictException('Payment is not pending.'); this.applySuccess(payment, 'mock-success'); return payment; }

  webhook(provider: PaymentProvider, rawBody: string, signature: string, payload: PaymentWebhook): { status: 'ok' | 'duplicate' } {
    if (!this.verifySignature(rawBody, signature)) throw new UnauthorizedException('Payment signature is invalid.');
    const eventKey = `${provider}:${payload.eventId}`; if (this.events.has(eventKey)) return { status: 'duplicate' };
    const event: WebhookEvent = { provider, eventId: payload.eventId, signatureValid: true, processed: false, processResult: 'ERROR', receivedAt: new Date().toISOString() }; this.events.set(eventKey, event);
    const payment = [...this.payments.values()].find((item) => item.provider === provider && item.providerOrderCode === payload.orderCode); if (!payment) { event.processResult = 'IGNORED'; event.processed = true; return { status: 'ok' }; }
    if (payload.code === '00') { if (payload.amount !== undefined && payload.amount !== payment.amountMinor) throw new ConflictException('Payment amount does not match booking total.'); this.applySuccess(payment, payload.transactionId ?? payload.eventId); event.processResult = 'APPLIED'; } else { payment.status = 'FAILED'; payment.failureReason = payload.desc ?? 'Provider declined payment.'; payment.updatedAt = new Date().toISOString(); event.processResult = 'APPLIED'; } event.processed = true; return { status: 'ok' };
  }

  eventsFor(provider?: PaymentProvider): readonly WebhookEvent[] { return [...this.events.values()].filter((event) => !provider || event.provider === provider); }
  private applySuccess(payment: Payment, transactionId: string): void { payment.status = 'SUCCESS'; payment.paidAt = new Date().toISOString(); payment.updatedAt = payment.paidAt; this.bookings.markPaid(payment.bookingId, transactionId); }
  private verifySignature(rawBody: string, signature: string): boolean { if (!this.checksumKey || !signature) return this.environment === 'mock' && signature === 'mock-signature'; const expected = createHmac('sha256', this.checksumKey).update(rawBody).digest('hex'); const left = Buffer.from(expected); const right = Buffer.from(signature); return left.length === right.length && timingSafeEqual(left, right); }
  private orderCode(): string { return `${Date.now()}`.slice(-10); }
}
