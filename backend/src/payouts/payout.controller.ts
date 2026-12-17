import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { CommissionDto, PayoutAccountDto, PayoutPaidDto, PayoutRejectDto } from './payout.dto';
import { PayoutService } from './payout.service';

/** The partner is always taken from the token, never from the request. */
@ApiTags('partner-payouts')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('partner/payouts')
export class PartnerPayoutController {
  constructor(private readonly payouts: PayoutService) {}

  @Get()
  @RequirePermissions('booking.read.property')
  async summary(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.payouts.summary(user.id) };
  }

  @Put('account')
  @RequirePermissions('booking.read.property')
  async saveAccount(@CurrentUser() user: AuthenticatedUser, @Body() body: PayoutAccountDto) {
    return { data: await this.payouts.saveAccount(user.id, body) };
  }

  @Post()
  @RequirePermissions('booking.read.property')
  async request(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.payouts.request(user.id) };
  }
}

@ApiTags('admin-payouts')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('admin/payouts')
export class AdminPayoutController {
  constructor(private readonly payouts: PayoutService) {}

  @Get()
  @RequirePermissions('payment.read.global')
  async overview() {
    return { data: await this.payouts.adminOverview() };
  }

  @Put('commission')
  @RequirePermissions('payment.reconcile.global')
  async commission(@CurrentUser() user: AuthenticatedUser, @Body() body: CommissionDto) {
    return { data: await this.payouts.setCommission(body.percent, user.id) };
  }

  @Post(':id/pay')
  @RequirePermissions('payment.reconcile.global')
  async pay(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: PayoutPaidDto) {
    return { data: await this.payouts.markPaid(id, user.id, body.transferRef) };
  }

  @Post(':id/reject')
  @RequirePermissions('payment.reconcile.global')
  async reject(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: PayoutRejectDto) {
    return { data: await this.payouts.reject(id, user.id, body.reason) };
  }
}
