import { InteractionModule } from '../interactions/interaction.module';
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { ReviewController } from './review.controller';
import { ReviewService } from './review.service';
import { SiteFeedbackController } from './site-feedback.controller';
import { SiteFeedbackService } from './site-feedback.service';

@Module({
  imports: [DatabaseModule, InteractionModule],
  controllers: [ReviewController, SiteFeedbackController],
  providers: [ReviewService, SiteFeedbackService],
  exports: [ReviewService, SiteFeedbackService],
})
export class ReviewModule {}
