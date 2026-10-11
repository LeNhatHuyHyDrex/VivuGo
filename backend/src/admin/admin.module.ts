import { Module } from '@nestjs/common';
import { BookingModule } from '../booking/booking.module';
import { ClaimModule } from '../claims/claim.module';
import { PaymentModule } from '../payments/payment.module';
import { ReviewModule } from '../reviews/review.module';
import { TripModule } from '../trips/trip.module';
import { AdminFeedbackController } from './admin-feedback.controller';
import { AdminTripController } from './admin-trip.controller';
import { AdminBookingController } from './admin-booking.controller';
import { AdminClaimController } from './admin-claim.controller';
import { AdminIdentityController } from './admin-identity.controller';
import { AdminIdentityService } from './admin-identity.service';
import { AdminOverviewController } from './admin-overview.controller';
import { AdminPaymentController } from './admin-payment.controller';
import { AdminReviewController } from './admin-review.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [ClaimModule, BookingModule, PaymentModule, ReviewModule, TripModule],
  controllers: [
    AdminOverviewController,
    AdminClaimController,
    AdminBookingController,
    AdminPaymentController,
    AdminReviewController,
    AdminFeedbackController,
    AdminTripController,
    AdminIdentityController,
  ],
  providers: [AdminService, AdminIdentityService],
})
export class AdminModule {}
