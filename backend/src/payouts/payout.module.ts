import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { NotificationModule } from '../notifications/notification.module';
import { AdminPayoutController, PartnerPayoutController } from './payout.controller';
import { PayoutService } from './payout.service';

@Module({
  imports: [DatabaseModule, NotificationModule],
  controllers: [PartnerPayoutController, AdminPayoutController],
  providers: [PayoutService],
})
export class PayoutModule {}
