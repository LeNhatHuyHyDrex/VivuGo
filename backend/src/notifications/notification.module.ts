import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { NotificationController } from './notification.controller';
import { NotificationService } from './notification.service';
import { FcmPushSender } from './push-sender';

@Module({
  imports: [DatabaseModule],
  controllers: [NotificationController],
  providers: [NotificationService, FcmPushSender],
  exports: [NotificationService],
})
export class NotificationModule {}
