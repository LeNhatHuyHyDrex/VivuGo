import { Body, Controller, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { PaymentService } from '../payments/payment.service';
import { PaymentReconcileDto } from './admin.dto';

/** Admin payment operations (AD-14). Reconcile records an audit decision, not a provider override. */
@ApiTags('admin-payments')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('admin/payments')
export class AdminPaymentController {
  constructor(private readonly payments: PaymentService) {}

  /** The switch between the practice checkout and real PayOS charging. */
  @Put('mode')
  @RequirePermissions('payment.reconcile.global')
  async setMode(@CurrentUser() user: AuthenticatedUser, @Body() body: { mode: string }) {
    return { data: await this.payments.setMode(body?.mode, user.id) };
  }

  @Get()
  @RequirePermissions('payment.read.global')
  async list() {
    return { data: await this.payments.listAll() };
  }

  @Get(':id')
  @RequirePermissions('payment.read.global')
  async get(@Param('id') id: string) {
    return { data: await this.payments.get(id) };
  }

  @Post(':id/reconcile')
  @RequirePermissions('payment.reconcile.global')
  async reconcile(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: PaymentReconcileDto
  ) {
    return { data: await this.payments.reconcile(id, user.id, body.reason) };
  }
}
