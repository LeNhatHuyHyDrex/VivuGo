import { Body, Controller, Get, Headers, Param, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { PaymentService } from './payment.service';
import { PaymentProvider } from './payment.types';

@Controller()
export class PaymentController {
  constructor(private readonly payments: PaymentService) {}
  @Post('payments') create(@Req() req: Request, @Headers('idempotency-key') key: string, @Body() body: { booking_id: string; provider?: PaymentProvider }) { return { data: this.payments.create({ bookingId: body.booking_id, userId: this.userId(req), provider: body.provider }, key) }; }
  @Get('payments/:id') get(@Req() req: Request, @Param('id') id: string) { return { data: this.payments.get(id, this.userId(req)) }; }
  @Post('payments/:id/simulate-success') simulate(@Req() req: Request, @Param('id') id: string) { return { data: this.payments.simulateSuccess(id, this.userId(req)) }; }
  @Post('webhooks/payments/:provider') webhook(@Param('provider') provider: PaymentProvider, @Headers('x-payos-signature') signature: string, @Body() body: Record<string, unknown>) { const rawBody = JSON.stringify(body); return this.payments.webhook(provider, rawBody, signature, { eventId: String(body.event_id ?? body.id ?? ''), orderCode: String(body.order_code ?? body.orderCode ?? ''), code: String(body.code ?? ''), desc: body.desc as string | undefined, amount: body.amount as number | undefined, transactionId: body.reference as string | undefined }); }
  private userId(req: Request): string { return (req.headers['x-user-id'] as string | undefined)?.trim() || 'demo-user'; }
}
