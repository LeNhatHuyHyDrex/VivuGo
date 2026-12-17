import { Body, Controller, Get, Headers, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { PaymentService } from './payment.service';
import { PaymentProvider } from './payment.types';

@Controller()
export class PaymentController {
  constructor(private readonly payments: PaymentService) {}

  @Post('payments')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('payment.create.own')
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Headers('idempotency-key') key: string,
    @Body() body: { booking_id: string }
  ) {
    return {
      data: await this.payments.create({ bookingId: body.booking_id, userId: user.id }, key),
    };
  }

  @Post('payments/sync')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('payment.create.own')
  async sync(@CurrentUser() user: AuthenticatedUser, @Body() body: { booking_id: string }) {
    return { data: await this.payments.syncByBooking(body.booking_id, user.id) };
  }

  /** Public: the web and the app show whether paying now costs real money. */
  @Get('payments/mode')
  async mode() {
    return { data: await this.payments.getModeInfo() };
  }

  /** Public: practice checkout reached by scanning its QR; the signed token is the credential. */
  @Get('payments/demo/:id')
  async demoView(@Param('id') id: string, @Query('t') token: string) {
    return { data: await this.payments.demoView(id, token) };
  }

  @Post('payments/demo/:id/confirm')
  async demoConfirm(@Param('id') id: string, @Body() body: { t: string }) {
    return { data: await this.payments.demoConfirm(id, body?.t) };
  }

  @Get('payments/:id')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('payment.read.own')
  async get(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.payments.get(id, user.id) };
  }

  @Post('payments/:id/simulate-success')
  @ApiBearerAuth()
  @UseGuards(FirebaseAuthGuard)
  @RequirePermissions('payment.create.own')
  async simulate(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { data: await this.payments.simulateSuccess(id, user.id) };
  }

  @Post('webhooks/payments/:provider')
  async webhook(
    @Param('provider') provider: PaymentProvider,
    @Headers('x-payos-signature') signature: string,
    @Body() body: Record<string, unknown>
  ) {
    if (provider === 'PAYOS' && body.data && typeof body.data === 'object') {
      return this.payments.payosWebhook(
        body.data as Record<string, unknown>,
        String(body.signature ?? '')
      );
    }
    const rawBody = JSON.stringify(body);
    return this.payments.webhook(provider, rawBody, signature, {
      eventId: String(body.event_id ?? body.id ?? ''),
      orderCode: String(body.order_code ?? body.orderCode ?? ''),
      code: String(body.code ?? ''),
      desc: body.desc as string | undefined,
      amount: body.amount as number | undefined,
      transactionId: body.reference as string | undefined,
    });
  }
}
