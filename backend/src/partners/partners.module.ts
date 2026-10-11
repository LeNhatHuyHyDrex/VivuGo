import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AdminListingController, AdminPartnerController, PartnerApplicationController } from './partners.controller';
import { PartnerOnboardingService } from './partner-onboarding.service';

@Module({
  imports: [DatabaseModule],
  controllers: [PartnerApplicationController, AdminPartnerController, AdminListingController],
  providers: [PartnerOnboardingService],
  exports: [PartnerOnboardingService],
})
export class PartnersModule {}
