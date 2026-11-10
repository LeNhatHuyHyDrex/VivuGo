import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { BookingController } from './booking.controller';
import { NotificationModule } from '../notifications/notification.module';
import { BookingService } from './booking.service';
import { PartnerBookingController } from './partner-booking.controller';

@Module({
  imports: [DatabaseModule, NotificationModule],
  controllers: [BookingController, PartnerBookingController],
  providers: [BookingService],
  exports: [BookingService],
})
export class BookingModule {}
