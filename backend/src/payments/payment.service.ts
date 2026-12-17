import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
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

/** How often pending PayOS orders are checked, so payment does not depend on a webhook or an open tab. */
const PAYOS_POLL_MS = 10_000;

/** DEMO: a VivuGo-hosted practice checkout, no money moves. REAL: PayOS, the customer is charged. */
export type PaymentMode = 'DEMO' | 'REAL';
const MODE_KEY = 'payment.mode';
/** `audit_logs.target_id` is a uuid column; this stands for the payment mode switch. */
const MODE_AUDIT_TARGET = '00000000-0000-4000-8000-000000000001';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class PaymentService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PaymentService.name);
  private pollTimer?: NodeJS.Timeout;
  private polling = false;
  private readonly checksumKey: string;
  private readonly environment: string;
  private readonly payosClientId: string;
  private readonly payosApiKey: string;
  private readonly webUrl: string;
  private readonly demoSecret: string;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly bookings: BookingService
  ) {
    this.checksumKey = this.config.get<string>('PAYOS_CHECKSUM_KEY') ?? '';
    this.environment = this.config.get<string>('PAYMENT_ENVIRONMENT') ?? 'mock';
    this.payosClientId = this.config.get<string>('PAYOS_CLIENT_ID') ?? '';
    this.payosApiKey = this.config.get<string>('PAYOS_API_KEY') ?? '';
    this.webUrl = (this.config.get<string>('WEB_URL') ?? 'http://localhost:5173').replace(/\/+$/, '');
    this.demoSecret = this.checksumKey || randomUUID();
  }

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID) return;
    if (this.environment !== 'payos') return;
    this.pollTimer = setInterval(() => void this.syncPending(), PAYOS_POLL_MS);
    this.pollTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = undefined;
  }

  /** Asks PayOS about every order whose room is still held. */
  async syncPending(): Promise<void> {
    if (this.polling) return;
    this.polling = true;
    try {
      const rows = await this.prisma.payment.findMany({
        where: { provider: 'PAYOS', status: 'PENDING', booking: { status: 'PENDING_PAYMENT' } },
        take: 20,
        orderBy: { createdAt: 'desc' },
      });
      for (const row of rows) {
        try {
          await this.syncRow(row);
        } catch (error) {
          this.logger.warn(`payment ${row.id} sync failed: ${error instanceof Error ? error.message : 'unknown'}`);
        }
      }
    } catch (error) {
      this.logger.warn(`payment sync failed: ${error instanceof Error ? error.message : 'unknown'}`);
    } finally {
      this.polling = false;
    }
  }

  private get payosConfigured(): boolean {
    return Boolean(this.checksumKey && this.payosClientId && this.payosApiKey);
  }

  /** Demo unless an admin has switched real payment on, so nobody is charged by accident. */
  async getMode(): Promise<PaymentMode> {
    const row = await this.prisma.systemSetting.findUnique({ where: { key: MODE_KEY } });
    return (row?.value as { mode?: string } | null)?.mode === 'REAL' ? 'REAL' : 'DEMO';
  }

  async getModeInfo(): Promise<{ mode: PaymentMode; realAvailable: boolean }> {
    return { mode: await this.getMode(), realAvailable: this.payosConfigured };
  }

  async setMode(mode: string, adminUserId: string): Promise<{ mode: PaymentMode; realAvailable: boolean }> {
    if (mode !== 'DEMO' && mode !== 'REAL') throw new BadRequestException('mode phải là DEMO hoặc REAL.');
    if (mode === 'REAL' && !this.payosConfigured)
      throw new ConflictException('Server chưa có khóa PayOS nên không bật được thanh toán thật.');
    const before = await this.getMode();
    const data = { value: { mode }, updatedBy: UUID.test(adminUserId) ? adminUserId : null };
    await this.prisma.systemSetting.upsert({
      where: { key: MODE_KEY },
      create: { key: MODE_KEY, description: 'Payment mode: DEMO (no money) or REAL (PayOS).', ...data },
      update: data,
    });
    await recordAuditLog(this.prisma, {
      actorId: adminUserId,
      action: 'payment.mode.update.global',
      targetType: 'SystemSetting',
      targetId: MODE_AUDIT_TARGET,
      before: { mode: before },
      after: { mode },
    });
    return this.getModeInfo();
  }

  async create(input: CreatePaymentInput, idempotencyKey: string): Promise<Payment> {
    if (!idempotencyKey.trim()) throw new BadRequestException('Idempotency-Key is required.');
    const booking = await this.bookings.get(input.bookingId, input.userId);
    if (booking.status !== 'PENDING_PAYMENT')
      throw new ConflictException('Booking is not awaiting payment.');
    if (booking.expiresAt && new Date(booking.expiresAt).getTime() <= Date.now())
      throw new ConflictException('Booking payment hold expired.');
    const mode = await this.getMode();
    const provider = input.provider ?? (mode === 'REAL' ? 'PAYOS' : 'MOCK');
    if (provider === 'MOCK' && mode !== 'DEMO') throw new ConflictException('Thanh toán thử đang tắt.');
    const prior = await this.prisma.payment.findFirst({
      where: { bookingId: booking.id, status: 'PENDING' },
    });
    if (prior) {
      if (prior.provider === provider) return this.toDomain(prior);
      await this.retire(prior);
    }
    if (provider === 'PAYOS' && !this.payosConfigured) {
      throw new ConflictException('PayOS payment provider is not configured.');
    }
    const id = randomUUID();
    const orderCode = this.orderCode();
    const expiresAt = booking.expiresAt ? new Date(booking.expiresAt) : null;
    const link =
      provider === 'PAYOS'
        ? await this.createPayosLink({
            orderCode: Number(orderCode),
            amount: booking.totalMinor,
            description: booking.bookingCode.slice(0, 25),
            expiresAt,
          })
        : null;
    const demoUrl = provider === 'MOCK' ? `${this.webUrl}/demo-pay/${id}?t=${this.demoToken(id)}` : null;
    const created = await this.prisma.payment.create({
      data: {
        id,
        bookingId: booking.id,
        provider,
        status: 'PENDING',
        amountMinor: BigInt(booking.totalMinor),
        currency: 'VND',
        providerOrderCode: orderCode,
        checkoutUrl: link?.checkoutUrl ?? demoUrl,
        qrPayload: demoUrl ? `${demoUrl}&scan=1` : (link?.qrCode ?? null),
        providerPayload: link ? { paymentLinkId: link.paymentLinkId } : undefined,
        expiresAt,
      },
    });
    return this.toDomain(created);
  }

  /** Closes a pending payment left over from the other mode so it can no longer be paid. */
  private async retire(row: PaymentRow): Promise<void> {
    if (row.provider === 'PAYOS') {
      const synced = await this.syncRow(row).catch(() => undefined);
      if (synced?.status === 'SUCCESS') throw new ConflictException('Đơn này đã được thanh toán.');
      await this.payosRequest('POST', `/v2/payment-requests/${row.providerOrderCode}/cancel`, {
        cancellationReason: 'Doi che do thanh toan',
      }).catch(() => undefined);
    }
    await this.prisma.payment.updateMany({
      where: { id: row.id, status: 'PENDING' },
      data: { status: 'FAILED', failureReason: 'Đổi chế độ thanh toán' },
    });
  }

  // ─── Demo checkout (no money moves). The signed link is the only credential. ───

  private demoToken(paymentId: string): string {
    return createHmac('sha256', this.demoSecret).update(`demo:${paymentId}`).digest('hex').slice(0, 32);
  }

  private async demoRow(id: string, token: string): Promise<PaymentRow> {
    const expected = Buffer.from(this.demoToken(id));
    const given = Buffer.from(String(token ?? ''));
    if (expected.length !== given.length || !timingSafeEqual(expected, given))
      throw new NotFoundException('Liên kết thanh toán thử không hợp lệ.');
    const row = await this.prisma.payment.findUnique({ where: { id } });
    if (!row || row.provider !== 'MOCK') throw new NotFoundException('Liên kết thanh toán thử không hợp lệ.');
    return row;
  }

  async demoView(id: string, token: string) {
    const row = await this.demoRow(id, token);
    const booking = await this.bookings.get(row.bookingId);
    const lapsed = Boolean(booking.expiresAt && new Date(booking.expiresAt).getTime() <= Date.now());
    const payable =
      row.status === 'PENDING' &&
      booking.status === 'PENDING_PAYMENT' &&
      !lapsed &&
      (await this.getMode()) === 'DEMO';
    return {
      bookingCode: booking.bookingCode,
      amountMinor: Number(row.amountMinor),
      paid: row.status === 'SUCCESS',
      payable,
      expiresAt: booking.expiresAt,
    };
  }

  async demoConfirm(id: string, token: string) {
    const row = await this.demoRow(id, token);
    if (row.status !== 'SUCCESS') {
      if (!(await this.demoView(id, token)).payable)
        throw new ConflictException('Giao dịch thử này không còn thanh toán được (hết hạn giữ phòng hoặc đã đổi chế độ).');
      await this.applySuccess(this.toDomain(row), `demo:${row.providerOrderCode}`);
    }
    return this.demoView(id, token);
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
    await this.confirmBooking(row.bookingId);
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

  /**
   * Pull the real status from PayOS. Lets the web settle a payment right after the customer returns
   * from checkout without depending on a publicly reachable webhook URL.
   */
  async syncByBooking(bookingId: string, userId: string): Promise<Payment | null> {
    await this.bookings.get(bookingId, userId);
    const row = await this.prisma.payment.findFirst({
      where: { bookingId },
      orderBy: { createdAt: 'desc' },
    });
    if (!row) return null;
    return this.syncRow(row);
  }

  private async syncRow(row: PaymentRow): Promise<Payment> {
    if (row.provider !== 'PAYOS' || row.status !== 'PENDING') return this.toDomain(row);
    const remote = await this.payosRequest<{ status: string; cancellationReason?: string }>(
      'GET',
      `/v2/payment-requests/${row.providerOrderCode}`
    );
    if (remote.status === 'PAID') return this.applySuccess(this.toDomain(row), `payos:${row.providerOrderCode}`);
    if (remote.status === 'CANCELLED' || remote.status === 'EXPIRED') {
      const updated = await this.prisma.payment.update({
        where: { id: row.id },
        data: {
          status: remote.status === 'EXPIRED' ? 'EXPIRED' : 'FAILED',
          failureReason: remote.cancellationReason ?? `PayOS: ${remote.status}`,
        },
      });
      return this.toDomain(updated);
    }
    return this.toDomain(row);
  }

  private async createPayosLink(input: {
    orderCode: number;
    amount: number;
    description: string;
    expiresAt: Date | null;
  }): Promise<{ checkoutUrl: string; qrCode: string; paymentLinkId: string }> {
    const returnUrl = `${this.webUrl}/bookings?payment=return`;
    const cancelUrl = `${this.webUrl}/bookings?payment=cancel`;
    const toSign = `amount=${input.amount}&cancelUrl=${cancelUrl}&description=${input.description}&orderCode=${input.orderCode}&returnUrl=${returnUrl}`;
    const expiredAt =
      input.expiresAt && input.expiresAt.getTime() > Date.now()
        ? Math.floor(input.expiresAt.getTime() / 1000)
        : undefined;
    return this.payosRequest('POST', '/v2/payment-requests', {
      orderCode: input.orderCode,
      amount: input.amount,
      description: input.description,
      returnUrl,
      cancelUrl,
      expiredAt,
      signature: createHmac('sha256', this.checksumKey).update(toSign).digest('hex'),
    });
  }

  private async payosRequest<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`https://api-merchant.payos.vn${path}`, {
        method,
        headers: {
          'content-type': 'application/json',
          'x-client-id': this.payosClientId,
          'x-api-key': this.payosApiKey,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new ServiceUnavailableException('Cannot reach the PayOS payment service.');
    }
    const json = (await res.json().catch(() => null)) as { code?: string; desc?: string; data?: T } | null;
    if (!res.ok || !json || json.code !== '00' || !json.data)
      throw new BadGatewayException(`PayOS error: ${json?.desc ?? res.status}`);
    return json.data;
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
    return this.applyEvent(provider, rawBody, signature, payload);
  }

  /**
   * The webhook PayOS really sends: `{ code, desc, data: {...}, signature }`, where the signature
   * is an HMAC over `data` as `key=value` pairs in alphabetical order.
   * https://payos.vn/docs/tich-hop-webhook/kiem-tra-du-lieu-voi-signature/
   */
  async payosWebhook(
    data: Record<string, unknown>,
    signature: string
  ): Promise<{ status: 'ok' | 'duplicate' }> {
    const signed = Object.keys(data)
      .sort()
      .map((key) => {
        const value = data[key];
        if (value === null || value === undefined) return `${key}=`;
        return `${key}=${typeof value === 'object' ? JSON.stringify(value) : String(value)}`;
      })
      .join('&');
    if (!this.checksumKey || !this.verifySignature(signed, signature))
      throw new UnauthorizedException('Payment signature is invalid.');
    const orderCode = String(data.orderCode ?? '');
    return this.applyEvent('PAYOS', JSON.stringify(data), signature, {
      eventId: `${orderCode}:${String(data.reference ?? '')}`,
      orderCode,
      code: String(data.code ?? ''),
      desc: data.desc as string | undefined,
      amount: data.amount as number | undefined,
      transactionId: data.reference as string | undefined,
    });
  }

  private async applyEvent(
    provider: PaymentProvider,
    rawBody: string,
    signature: string,
    payload: PaymentWebhook
  ): Promise<{ status: 'ok' | 'duplicate' }> {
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
      // The poller or the web tab may have settled it first.
      if (payment.status !== 'SUCCESS') {
        await this.applySuccess(this.toDomain(payment), payload.transactionId ?? payload.eventId);
      }
      await this.finishEvent(eventId, 'APPLIED', { paymentId: payment.id });
    } else {
      if (payment.status !== 'SUCCESS') {
        await this.prisma.payment.update({
          where: { id: payment.id },
          data: { status: 'FAILED', failureReason: payload.desc ?? 'Provider declined payment.' },
        });
      }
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
    // The poller, the webhook and an open tab can all arrive together: only one may settle.
    const claimed = await this.prisma.payment.updateMany({
      where: { id: payment.id, status: { not: 'SUCCESS' } },
      data: { status: 'SUCCESS', paidAt, providerTransactionId: transactionId },
    });
    if (claimed.count === 0) return { ...payment, status: 'SUCCESS' };
    try {
      await this.bookings.markPaid(payment.bookingId, transactionId);
      await this.confirmBooking(payment.bookingId);
    } catch (error) {
      // Money is in but the room is no longer held: keep the SUCCESS record for a manual refund.
      this.logger.error(
        `payment ${payment.id} received for booking ${payment.bookingId} which cannot be paid: ${error instanceof Error ? error.message : 'unknown'}`
      );
    }
    return { ...payment, status: 'SUCCESS', paidAt: paidAt.toISOString() };
  }

  /** Instant booking: a paid room is confirmed at once. A failure leaves it PAID, never unpaid. */
  private async confirmBooking(bookingId: string): Promise<void> {
    try {
      await this.bookings.confirm(bookingId);
    } catch (error) {
      this.logger.warn(`booking ${bookingId} paid but not confirmed: ${error instanceof Error ? error.message : 'unknown'}`);
    }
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
