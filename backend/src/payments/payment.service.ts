import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Payment as PaymentRow, Prisma } from '@prisma/client';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import { recordAuditLog } from '../common/audit-log';
import { BookingService } from '../booking/booking.service';
import {
  Payment,
  PaymentProvider,
  PaymentStatus,
  PaymentWebhook,
  WebhookEvent,
} from './payment.types';

type CreatePaymentInput = { bookingId: string; userId: string; provider?: PaymentProvider };

@Injectable()
export class PaymentService {
  private readonly checksumKey: string;
  private readonly environment: string;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly bookings: BookingService
  ) {
    this.checksumKey = this.config.get<string>('PAYOS_CHECKSUM_KEY') ?? '';
    this.environment = this.config.get<string>('PAYMENT_ENVIRONMENT') ?? 'mock';
  }

  async create(input: CreatePaymentInput, idempotencyKey: string): Promise<Payment> {
    if (!idempotencyKey.trim()) throw new BadRequestException('Idempotency-Key is required.');
    const booking = await this.bookings.get(input.bookingId, input.userId);
    if (booking.status !== 'PENDING_PAYMENT')
      throw new ConflictException('Booking is not awaiting payment.');
    const prior = await this.prisma.payment.findFirst({
      where: { bookingId: booking.id, status: 'PENDING' },
    });
    if (prior) return this.toDomain(prior);
    const provider = input.provider ?? (this.environment === 'payos' ? 'PAYOS' : 'MOCK');
    if (provider === 'MOCK' && process.env.NODE_ENV === 'production') {
      throw new ConflictException('Mock payment is disabled in production.');
    }
    if (provider === 'PAYOS' && !this.checksumKey) {
      throw new ConflictException('PayOS payment provider is not configured.');
    }
    const created = await this.prisma.payment.create({
      data: {
        id: randomUUID(),
        bookingId: booking.id,
        provider,
        status: 'PENDING',
        amountMinor: BigInt(booking.totalMinor),
        currency: 'VND',
        providerOrderCode: this.orderCode(),
        checkoutUrl: null,
        qrPayload:
          provider === 'MOCK' ? `VIVUGO|${booking.bookingCode}|${booking.totalMinor}` : null,
        expiresAt: booking.expiresAt ? new Date(booking.expiresAt) : null,
      },
    });
    return this.toDomain(created);
  }

  async get(id: string, userId?: string): Promise<Payment> {
    const row = await this.prisma.payment.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Payment not found.');
    if (userId) await this.bookings.get(row.bookingId, userId);
    return this.toDomain(row);
  }

  /** Admin scope: every payment record, newest first. */
  async listAll(): Promise<Payment[]> {
    const rows = await this.prisma.payment.findMany({ orderBy: { createdAt: 'desc' } });
    return rows.map((row) => this.toDomain(row));
  }

  /**
   * Manual reconciliation.
   *
   * `docs/api/RBAC_MATRIX.md` §2.4 states payment confirmation comes only from a verified webhook
   * or an admin reconcile. This records the admin decision in `audit_logs`, marks the payment
   * SUCCESS, and moves the booking to PAID through the normal state machine.
   */
  async reconcile(id: string, adminUserId: string, reason?: string): Promise<Payment> {
    const row = await this.prisma.payment.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Payment not found.');
    if (row.status === 'SUCCESS') throw new ConflictException('Payment is already reconciled.');
    const booking = await this.bookings.get(row.bookingId);
    if (booking.status !== 'PENDING_PAYMENT')
      throw new ConflictException('Only a booking awaiting payment can be reconciled.');
    const updated = await this.prisma.payment.update({
      where: { id },
      data: {
        status: 'SUCCESS',
        paidAt: new Date(),
        providerTransactionId: `manual-reconcile:${adminUserId}`,
      },
    });
    await this.bookings.markPaid(row.bookingId, adminUserId, 'ADMIN');
    await recordAuditLog(this.prisma, {
      actorId: adminUserId,
      action: 'payment.reconcile.global',
      targetType: 'Payment',
      targetId: id,
      before: { status: row.status },
      after: { status: 'SUCCESS', reason: reason?.trim() || null },
    });
    return this.toDomain(updated);
  }

  async simulateSuccess(id: string, userId: string): Promise<Payment> {
    if (this.environment !== 'mock')
      throw new ConflictException('Mock payment is disabled outside PAYMENT_ENVIRONMENT=mock.');
    const payment = await this.get(id, userId);
    if (payment.status !== 'PENDING') throw new ConflictException('Payment is not pending.');
    return this.applySuccess(payment, 'mock-success');
  }

  async webhook(
    provider: PaymentProvider,
    rawBody: string,
    signature: string,
    payload: PaymentWebhook
  ): Promise<{ status: 'ok' | 'duplicate' }> {
    if (!this.verifySignature(rawBody, signature))
      throw new UnauthorizedException('Payment signature is invalid.');
    let eventId: string;
    try {
      const event = await this.prisma.paymentWebhookEvent.create({
        data: {
          id: randomUUID(),
          provider,
          eventId: payload.eventId,
          signature,
          signatureValid: true,
          rawBody: this.parseBody(rawBody),
          processResult: 'ERROR',
        },
      });
      eventId = event.id;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        return { status: 'duplicate' };
      throw error;
    }
    const payment = await this.prisma.payment.findFirst({
      where: { provider, providerOrderCode: payload.orderCode },
    });
    if (!payment) {
      await this.finishEvent(eventId, 'IGNORED');
      return { status: 'ok' };
    }
    if (payload.code === '00') {
      if (payload.amount !== undefined && payload.amount !== Number(payment.amountMinor)) {
        await this.finishEvent(eventId, 'ERROR', {
          error: 'Payment amount does not match booking total.',
        });
        throw new ConflictException('Payment amount does not match booking total.');
      }
      await this.applySuccess(this.toDomain(payment), payload.transactionId ?? payload.eventId);
      await this.finishEvent(eventId, 'APPLIED', { paymentId: payment.id });
    } else {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'FAILED', failureReason: payload.desc ?? 'Provider declined payment.' },
      });
      await this.finishEvent(eventId, 'APPLIED', { paymentId: payment.id });
    }
    return { status: 'ok' };
  }

  async eventsFor(provider?: PaymentProvider): Promise<readonly WebhookEvent[]> {
    const rows = await this.prisma.paymentWebhookEvent.findMany({
      where: provider ? { provider } : undefined,
      orderBy: { receivedAt: 'asc' },
    });
    return rows.map((row) => ({
      provider: row.provider as PaymentProvider,
      eventId: row.eventId,
      signatureValid: row.signatureValid,
      processed: row.processedAt !== null,
      processResult: (row.processResult ?? 'ERROR') as WebhookEvent['processResult'],
      receivedAt: row.receivedAt.toISOString(),
    }));
  }

  private async applySuccess(payment: Payment, transactionId: string): Promise<Payment> {
    const paidAt = new Date();
    const updated = await this.prisma.payment.update({
      where: { id: payment.id },
      data: { status: 'SUCCESS', paidAt, providerTransactionId: transactionId },
    });
    await this.bookings.markPaid(payment.bookingId, transactionId);
    return this.toDomain(updated);
  }

  private async finishEvent(
    id: string,
    processResult: 'APPLIED' | 'IGNORED' | 'ERROR',
    extra: { paymentId?: string; error?: string } = {}
  ): Promise<void> {
    await this.prisma.paymentWebhookEvent.update({
      where: { id },
      data: {
        processedAt: new Date(),
        processResult,
        paymentId: extra.paymentId ?? null,
        error: extra.error ?? null,
      },
    });
  }

  private toDomain(row: PaymentRow): Payment {
    return {
      id: row.id,
      bookingId: row.bookingId,
      provider: row.provider as PaymentProvider,
      status: row.status as PaymentStatus,
      amountMinor: Number(row.amountMinor),
      currency: 'VND',
      providerOrderCode: row.providerOrderCode,
      checkoutUrl: row.checkoutUrl ?? undefined,
      qrPayload: row.qrPayload ?? undefined,
      expiresAt: row.expiresAt?.toISOString() ?? '',
      paidAt: row.paidAt?.toISOString(),
      failureReason: row.failureReason ?? undefined,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private parseBody(rawBody: string): Prisma.InputJsonValue {
    try {
      return JSON.parse(rawBody) as Prisma.InputJsonValue;
    } catch {
      return { raw: rawBody };
    }
  }

  private verifySignature(rawBody: string, signature: string): boolean {
    if (!this.checksumKey || !signature)
      return this.environment === 'mock' && signature === 'mock-signature';
    const expected = createHmac('sha256', this.checksumKey).update(rawBody).digest('hex');
    const left = Buffer.from(expected);
    const right = Buffer.from(signature);
    return left.length === right.length && timingSafeEqual(left, right);
  }

  private orderCode(): string {
    return `${Date.now()}`.slice(-10);
  }
}
