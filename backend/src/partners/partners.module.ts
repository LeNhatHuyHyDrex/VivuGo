import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AdminListingController, AdminPartnerController, PartnerApplicationController } from './partners.controller';
import { NotificationModule } from '../notifications/notification.module';
import { PartnerOnboardingService } from './partner-onboarding.service';

@Module({
  imports: [DatabaseModule, NotificationModule],
  controllers: [PartnerApplicationController, AdminPartnerController, AdminListingController],
  providers: [PartnerOnboardingService],
  exports: [PartnerOnboardingService],
})
export class PartnersModule {}
