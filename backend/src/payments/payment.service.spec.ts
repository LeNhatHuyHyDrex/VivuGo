import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { createHmac } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import { BookingService } from '../booking/booking.service';
import { PaymentService } from './payment.service';

const USER_ID = '33333333-3333-4333-8333-333333333333';
const CHECKSUM_KEY = 'secret';

function config(values: Record<string, string>): ConfigService {
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

/** Minimal Booking domain object returned by the mocked BookingService. */
function booking(over: Record<string, unknown> = {}) {
  return {
    id: 'booking-1',
    bookingCode: 'VVG-2099-ABC123',
    totalMinor: 2500000,
    status: 'PENDING_PAYMENT',
    expiresAt: '2099-10-01T00:15:00.000Z',
    ...over,
  };
}

/** Minimal Payment row as returned by Prisma (payments). */
function paymentRow(over: Record<string, unknown> = {}) {
  return {
    id: 'payment-1',
    bookingId: 'booking-1',
    provider: 'PAYOS',
    status: 'PENDING',
    amountMinor: 2500000n,
    currency: 'VND',
    providerOrderCode: '1234567890',
    providerTransactionId: null,
    providerPayload: null,
    checkoutUrl: null,
    qrPayload: null,
    expiresAt: new Date('2099-10-01T00:15:00.000Z'),
    paidAt: null,
    failureReason: null,
    createdAt: new Date('2099-10-01T00:00:00.000Z'),
    updatedAt: new Date('2099-10-01T00:00:00.000Z'),
    ...over,
  };
}

describe('PaymentService (Prisma-backed)', () => {
  let prisma: Record<string, any>;
  let bookings: { get: jest.Mock; markPaid: jest.Mock; confirm: jest.Mock };
  let payments: PaymentService;

  const sign = (raw: string) => createHmac('sha256', CHECKSUM_KEY).update(raw).digest('hex');

  beforeEach(() => {
    prisma = {
      payment: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      systemSetting: { findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn() },
      paymentWebhookEvent: {
        create: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn(),
      },
      auditLog: { create: jest.fn() },
    };
    bookings = {
      get: jest.fn().mockResolvedValue(booking()),
      markPaid: jest.fn().mockResolvedValue(booking({ status: 'PAID' })),
      confirm: jest.fn().mockResolvedValue(booking({ status: 'CONFIRMED' })),
    };
    payments = new PaymentService(
      config({ PAYOS_CHECKSUM_KEY: CHECKSUM_KEY, PAYMENT_ENVIRONMENT: 'mock' }),
      prisma as unknown as PrismaService,
      bookings as unknown as BookingService
    );
  });

  describe('create', () => {
    it('persists a mock QR payment and returns the existing pending payment on retry', async () => {
      prisma.payment.findFirst.mockResolvedValueOnce(null);
      prisma.payment.create.mockResolvedValue(
        paymentRow({ provider: 'MOCK', qrPayload: 'VIVUGO|VVG-2099-ABC123|2500000' })
      );

      const first = await payments.create(
        { bookingId: 'booking-1', userId: USER_ID, provider: 'MOCK' },
        'key-1'
      );

      expect(first.provider).toBe('MOCK');
      expect(first.qrPayload).toContain('VVG-2099-ABC123');
      expect(prisma.payment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            bookingId: 'booking-1',
            status: 'PENDING',
            amountMinor: 2500000n,
            provider: 'MOCK',
          }),
        })
      );

      prisma.payment.findFirst.mockResolvedValueOnce(paymentRow({ provider: 'MOCK' }));
      const second = await payments.create(
        { bookingId: 'booking-1', userId: USER_ID, provider: 'MOCK' },
        'key-1'
      );
      expect(second.id).toBe(first.id);
      expect(prisma.payment.create).toHaveBeenCalledTimes(1);
    });

    it('refuses a booking that is not awaiting payment', async () => {
      bookings.get.mockResolvedValue(booking({ status: 'PAID' }));

      await expect(
        payments.create({ bookingId: 'booking-1', userId: USER_ID }, 'key-1')
      ).rejects.toThrow('not awaiting payment');
      expect(prisma.payment.create).not.toHaveBeenCalled();
    });

    it('refuses to pay a booking whose hold has expired', async () => {
      bookings.get.mockResolvedValue(booking({ expiresAt: '2000-01-01T00:00:00.000Z' }));

      await expect(
        payments.create({ bookingId: 'booking-1', userId: USER_ID }, 'key-1')
      ).rejects.toThrow('hold expired');
      expect(prisma.payment.create).not.toHaveBeenCalled();
    });

    it('requires an idempotency key', async () => {
      await expect(
        payments.create({ bookingId: 'booking-1', userId: USER_ID }, '  ')
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('simulateSuccess', () => {
    it('marks the payment and booking paid in mock environment', async () => {
      prisma.payment.findUnique.mockResolvedValue(paymentRow({ provider: 'MOCK' }));
      prisma.payment.update.mockResolvedValue(
        paymentRow({ provider: 'MOCK', status: 'SUCCESS', paidAt: new Date() })
      );

      const result = await payments.simulateSuccess('payment-1', USER_ID);

      expect(result.status).toBe('SUCCESS');
      expect(bookings.markPaid).toHaveBeenCalledWith('booking-1', 'mock-success');
    });

    it('is disabled outside the mock environment', async () => {
      const live = new PaymentService(
        config({ PAYOS_CHECKSUM_KEY: CHECKSUM_KEY, PAYMENT_ENVIRONMENT: 'production' }),
        prisma as unknown as PrismaService,
        bookings as unknown as BookingService
      );

      await expect(live.simulateSuccess('payment-1', USER_ID)).rejects.toThrow(
        'disabled outside PAYMENT_ENVIRONMENT=mock'
      );
      expect(prisma.payment.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('webhook', () => {
    const payload = { eventId: 'evt-1', orderCode: '1234567890', code: '00', amount: 2500000 };
    const raw = JSON.stringify(payload);

    it('verifies the signature, applies success and records the event as APPLIED', async () => {
      prisma.paymentWebhookEvent.create.mockResolvedValue({ id: 'event-row-1' });
      prisma.payment.findFirst.mockResolvedValue(paymentRow());
      prisma.payment.update.mockResolvedValue(
        paymentRow({ status: 'SUCCESS', paidAt: new Date() })
      );

      const result = await payments.webhook('PAYOS', raw, sign(raw), payload);

      expect(result).toEqual({ status: 'ok' });
      expect(prisma.paymentWebhookEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            provider: 'PAYOS',
            eventId: 'evt-1',
            signatureValid: true,
          }),
        })
      );
      expect(bookings.markPaid).toHaveBeenCalledWith('booking-1', 'evt-1');
      expect(prisma.paymentWebhookEvent.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'event-row-1' },
          data: expect.objectContaining({ processResult: 'APPLIED', paymentId: 'payment-1' }),
        })
      );
    });

    it('deduplicates a repeated provider event via the unique constraint', async () => {
      prisma.paymentWebhookEvent.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('duplicate', {
          code: 'P2002',
          clientVersion: '6.3.0',
        })
      );

      const result = await payments.webhook('PAYOS', raw, sign(raw), payload);

      expect(result).toEqual({ status: 'duplicate' });
      expect(prisma.payment.findFirst).not.toHaveBeenCalled();
      expect(bookings.markPaid).not.toHaveBeenCalled();
    });

    it('rejects an invalid signature before touching persistence', async () => {
      await expect(payments.webhook('PAYOS', raw, 'bad-signature', payload)).rejects.toThrow(
        UnauthorizedException
      );
      expect(prisma.paymentWebhookEvent.create).not.toHaveBeenCalled();
    });

    it('marks a declined payment FAILED without paying the booking', async () => {
      const declined = { eventId: 'evt-2', orderCode: '1234567890', code: '01', desc: 'declined' };
      const declinedRaw = JSON.stringify(declined);
      prisma.paymentWebhookEvent.create.mockResolvedValue({ id: 'event-row-2' });
      prisma.payment.findFirst.mockResolvedValue(paymentRow());
      prisma.payment.update.mockResolvedValue(paymentRow({ status: 'FAILED' }));

      const result = await payments.webhook('PAYOS', declinedRaw, sign(declinedRaw), declined);

      expect(result).toEqual({ status: 'ok' });
      expect(prisma.payment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: 'FAILED', failureReason: 'declined' }),
        })
      );
      expect(bookings.markPaid).not.toHaveBeenCalled();
    });

    it('rejects an amount mismatch and leaves the booking unpaid', async () => {
      const mismatched = { eventId: 'evt-3', orderCode: '1234567890', code: '00', amount: 999 };
      const mismatchedRaw = JSON.stringify(mismatched);
      prisma.paymentWebhookEvent.create.mockResolvedValue({ id: 'event-row-3' });
      prisma.payment.findFirst.mockResolvedValue(paymentRow());

      await expect(
        payments.webhook('PAYOS', mismatchedRaw, sign(mismatchedRaw), mismatched)
      ).rejects.toThrow(ConflictException);
      expect(bookings.markPaid).not.toHaveBeenCalled();
      expect(prisma.paymentWebhookEvent.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ processResult: 'ERROR' }) })
      );
    });

    it('ignores an event for an unknown order code', async () => {
      const unknown = { eventId: 'evt-4', orderCode: 'does-not-exist', code: '00' };
      const unknownRaw = JSON.stringify(unknown);
      prisma.paymentWebhookEvent.create.mockResolvedValue({ id: 'event-row-4' });
      prisma.payment.findFirst.mockResolvedValue(null);

      const result = await payments.webhook('PAYOS', unknownRaw, sign(unknownRaw), unknown);

      expect(result).toEqual({ status: 'ok' });
      expect(prisma.paymentWebhookEvent.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ processResult: 'IGNORED' }) })
      );
    });
  });

  describe('eventsFor', () => {
    it('maps persisted webhook events to the domain shape', async () => {
      prisma.paymentWebhookEvent.findMany.mockResolvedValue([
        {
          provider: 'PAYOS',
          eventId: 'evt-1',
          signatureValid: true,
          processResult: 'APPLIED',
          processedAt: new Date('2099-10-01T00:01:00.000Z'),
          receivedAt: new Date('2099-10-01T00:00:00.000Z'),
        },
      ]);

      const events = await payments.eventsFor('PAYOS');

      expect(prisma.paymentWebhookEvent.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { provider: 'PAYOS' } })
      );
      expect(events).toEqual([
        {
          provider: 'PAYOS',
          eventId: 'evt-1',
          signatureValid: true,
          processed: true,
          processResult: 'APPLIED',
          receivedAt: '2099-10-01T00:00:00.000Z',
        },
      ]);
    });
  });

  describe('admin reads and reconcile', () => {
    it('lists every payment, newest first', async () => {
      prisma.payment.findMany.mockResolvedValue([paymentRow({ id: 'payment-2' }), paymentRow()]);

      const rows = await payments.listAll();

      expect(rows.map((row) => row.id)).toEqual(['payment-2', 'payment-1']);
      expect(prisma.payment.findMany).toHaveBeenCalledWith({ orderBy: { createdAt: 'desc' } });
    });

    it('reconciles a pending payment, pays the booking and writes an audit record', async () => {
      const paymentId = '99999999-9999-4999-8999-999999999999';
      prisma.payment.findUnique.mockResolvedValue(paymentRow({ id: paymentId }));
      prisma.payment.update.mockResolvedValue(
        paymentRow({ id: paymentId, status: 'SUCCESS', paidAt: new Date() })
      );

      const result = await payments.reconcile(
        paymentId,
        USER_ID,
        'Matched the provider dashboard.'
      );

      expect(result.status).toBe('SUCCESS');
      expect(prisma.payment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: paymentId },
          data: expect.objectContaining({ status: 'SUCCESS', paidAt: expect.any(Date) }),
        })
      );
      expect(bookings.markPaid).toHaveBeenCalledWith('booking-1', USER_ID, 'ADMIN');
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorId: USER_ID,
            action: 'payment.reconcile.global',
            targetType: 'Payment',
            targetId: paymentId,
            after: { status: 'SUCCESS', reason: 'Matched the provider dashboard.' },
          }),
        })
      );
    });

    it('refuses to reconcile a payment that already succeeded', async () => {
      prisma.payment.findUnique.mockResolvedValue(paymentRow({ status: 'SUCCESS' }));

      await expect(payments.reconcile('payment-1', USER_ID)).rejects.toThrow('already reconciled');
      expect(prisma.payment.update).not.toHaveBeenCalled();
      expect(bookings.markPaid).not.toHaveBeenCalled();
    });

    it('refuses to reconcile a booking that is not awaiting payment', async () => {
      prisma.payment.findUnique.mockResolvedValue(paymentRow());
      bookings.get.mockResolvedValue(booking({ status: 'CONFIRMED' }));

      await expect(payments.reconcile('payment-1', USER_ID)).rejects.toThrow(
        'Only a booking awaiting payment can be reconciled.'
      );
      expect(prisma.payment.update).not.toHaveBeenCalled();
    });
  });

  describe('payment mode and demo checkout', () => {
    const view = (over: Record<string, unknown> = {}) => paymentRow({ provider: 'MOCK', ...over });
    const tokenFrom = async () => {
      prisma.payment.findFirst.mockResolvedValueOnce(null);
      prisma.payment.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
        paymentRow({ ...data, amountMinor: 2500000n })
      );
      const created = await payments.create({ bookingId: 'booking-1', userId: USER_ID }, 'k');
      return { created, token: new URL(created.checkoutUrl!).searchParams.get('t')! };
    };

    it('defaults to DEMO and hands out a demo checkout instead of PayOS', async () => {
      const fetchSpy = jest.spyOn(global, 'fetch');
      const { created } = await tokenFrom();

      expect(await payments.getMode()).toBe('DEMO');
      expect(created.provider).toBe('MOCK');
      expect(created.checkoutUrl).toContain('/demo-pay/');
      expect(created.qrPayload).toContain('scan=1');
      expect(fetchSpy).not.toHaveBeenCalled();
      fetchSpy.mockRestore();
    });

    it('pays the booking once the signed demo link is confirmed', async () => {
      const { created, token } = await tokenFrom();
      prisma.payment.findUnique.mockResolvedValue(view({ id: created.id }));

      await payments.demoConfirm(created.id, token);

      expect(bookings.markPaid).toHaveBeenCalledWith('booking-1', 'demo:1234567890');
      expect(bookings.confirm).toHaveBeenCalledWith('booking-1');
    });

    it('rejects a forged demo link', async () => {
      await expect(payments.demoConfirm('payment-1', 'guess')).rejects.toThrow('không hợp lệ');
      expect(prisma.payment.findUnique).not.toHaveBeenCalled();
      expect(bookings.markPaid).not.toHaveBeenCalled();
    });

    it('stops accepting demo confirmations once real payment is switched on', async () => {
      const { created, token } = await tokenFrom();
      prisma.payment.findUnique.mockResolvedValue(view({ id: created.id }));
      prisma.systemSetting.findUnique.mockResolvedValue({ value: { mode: 'REAL' } });

      await expect(payments.demoConfirm(created.id, token)).rejects.toThrow(ConflictException);
      expect(bookings.markPaid).not.toHaveBeenCalled();
    });

    it('does not settle twice when two confirmations race', async () => {
      const { created, token } = await tokenFrom();
      prisma.payment.findUnique.mockResolvedValue(view({ id: created.id }));
      prisma.payment.updateMany.mockResolvedValueOnce({ count: 0 });

      await payments.demoConfirm(created.id, token);

      expect(bookings.markPaid).not.toHaveBeenCalled();
    });

    it('refuses to switch to REAL without PayOS keys', async () => {
      await expect(payments.setMode('REAL', USER_ID)).rejects.toThrow('PayOS');
      expect(prisma.systemSetting.upsert).not.toHaveBeenCalled();
    });

    it('stores the switch and audits it', async () => {
      await payments.setMode('DEMO', USER_ID);

      expect(prisma.systemSetting.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ where: { key: 'payment.mode' } })
      );
      expect(prisma.auditLog.create).toHaveBeenCalled();
    });
  });

  describe('PayOS provider', () => {
    let payos: PaymentService;
    const fetchMock = jest.fn();
    const reply = (data: unknown) =>
      fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ code: '00', desc: 'success', data }) });

    beforeEach(() => {
      fetchMock.mockReset();
      prisma.systemSetting.findUnique.mockResolvedValue({ value: { mode: 'REAL' } });
      jest.spyOn(global, 'fetch').mockImplementation(fetchMock as unknown as typeof fetch);
      payos = new PaymentService(
        config({
          PAYOS_CHECKSUM_KEY: CHECKSUM_KEY,
          PAYOS_CLIENT_ID: 'cid',
          PAYOS_API_KEY: 'akey',
          PAYMENT_ENVIRONMENT: 'payos',
          WEB_URL: 'http://localhost:3010/',
        }),
        prisma as unknown as PrismaService,
        bookings as unknown as BookingService
      );
    });
    afterEach(() => jest.restoreAllMocks());

    it('creates a signed payment link and stores checkoutUrl + QR', async () => {
      prisma.payment.findFirst.mockResolvedValueOnce(null);
      reply({ checkoutUrl: 'https://pay.payos.vn/web/x', qrCode: 'QR', paymentLinkId: 'pl-1' });
      prisma.payment.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
        paymentRow({ ...data, amountMinor: 2500000n })
      );

      const result = await payos.create({ bookingId: 'booking-1', userId: USER_ID }, 'k');

      expect(result.checkoutUrl).toBe('https://pay.payos.vn/web/x');
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://api-merchant.payos.vn/v2/payment-requests');
      expect(init.headers['x-api-key']).toBe('akey');
      const sent = JSON.parse(init.body);
      expect(sent.returnUrl).toBe('http://localhost:3010/bookings?payment=return');
      const expected = sign(
        `amount=2500000&cancelUrl=${sent.cancelUrl}&description=VVG-2099-ABC123&orderCode=${sent.orderCode}&returnUrl=${sent.returnUrl}`
      );
      expect(sent.signature).toBe(expected);
    });

    it('settles a PENDING payment when PayOS reports PAID', async () => {
      prisma.payment.findFirst.mockResolvedValueOnce(paymentRow());
      reply({ status: 'PAID' });
      prisma.payment.update.mockResolvedValue(paymentRow({ status: 'SUCCESS' }));

      const result = await payos.syncByBooking('booking-1', USER_ID);

      expect(result?.status).toBe('SUCCESS');
      expect(bookings.markPaid).toHaveBeenCalledWith('booking-1', 'payos:1234567890');
      expect(bookings.confirm).toHaveBeenCalledWith('booking-1');
    });

    it('settles held orders from the background poll', async () => {
      prisma.payment.findMany.mockResolvedValueOnce([paymentRow()]);
      reply({ status: 'PAID' });
      prisma.payment.update.mockResolvedValue(paymentRow({ status: 'SUCCESS' }));

      await payos.syncPending();

      expect(bookings.confirm).toHaveBeenCalledWith('booking-1');
    });

    it('accepts a webhook signed the way PayOS signs it', async () => {
      const data = { orderCode: 1234567890, amount: 2500000, code: '00', desc: 'success', reference: 'FT1', counterAccountName: null };
      const signature = sign('amount=2500000&code=00&counterAccountName=&desc=success&orderCode=1234567890&reference=FT1');
      prisma.paymentWebhookEvent.create.mockResolvedValue({ id: 'event-1' });
      prisma.payment.findFirst.mockResolvedValueOnce(paymentRow());
      prisma.payment.update.mockResolvedValue(paymentRow({ status: 'SUCCESS' }));

      await expect(payos.payosWebhook(data, signature)).resolves.toEqual({ status: 'ok' });
      expect(bookings.markPaid).toHaveBeenCalledWith('booking-1', 'FT1');
      await expect(payos.payosWebhook(data, 'bad')).rejects.toThrow(UnauthorizedException);
    });

    it('marks the payment failed when the customer cancels at PayOS', async () => {
      prisma.payment.findFirst.mockResolvedValueOnce(paymentRow());
      reply({ status: 'CANCELLED' });
      prisma.payment.update.mockResolvedValue(paymentRow({ status: 'FAILED' }));

      const result = await payos.syncByBooking('booking-1', USER_ID);

      expect(result?.status).toBe('FAILED');
      expect(bookings.markPaid).not.toHaveBeenCalled();
    });
  });
});
