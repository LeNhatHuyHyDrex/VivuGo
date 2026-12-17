import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthModule } from './health/health.module';
import { validateEnvironment } from './config/environment.validation';
import { RequestIdMiddleware } from './common/request-id.middleware';
import { RateLimitMiddleware } from './common/rate-limit.middleware';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { LocationModule } from './location/location.module';
import { ClaimModule } from './claims/claim.module';
import { ListingModule } from './listings/listing.module';
import { BookingModule } from './booking/booking.module';
import { PaymentModule } from './payments/payment.module';
import { AiModule } from './ai/ai.module';
import { TripModule } from './trips/trip.module';
import { AdminModule } from './admin/admin.module';
import { NewsModule } from './news/news.module';
import { ProfileModule } from './profile/profile.module';
import { ReviewModule } from './reviews/review.module';
import { NotificationModule } from './notifications/notification.module';
import { MediaModule } from './media/media.module';
import { SettingsModule } from './settings/settings.module';
import { PartnersModule } from './partners/partners.module';
import { RestaurantsModule } from './restaurants/restaurants.module';
import { InteractionModule } from './interactions/interaction.module';
import { PersonalizationModule } from './personalization/personalization.module';
import { PayoutModule } from './payouts/payout.module';
import { ContentModule } from './content/content.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      expandVariables: false,
      validate: validateEnvironment,
      envFilePath: ['.env.local', '.env'],
    }),
    HealthModule,
    DatabaseModule,
    AuthModule,
    CatalogModule,
    LocationModule,
    ClaimModule,
    ListingModule,
    BookingModule,
    PaymentModule,
    AiModule,
    TripModule,
    NewsModule,
    ProfileModule,
    ReviewModule,
    NotificationModule,
    MediaModule,
    SettingsModule,
    PartnersModule,
    RestaurantsModule,
    AdminModule,
    ContentModule,
    InteractionModule,
    PersonalizationModule,
    PayoutModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware, RateLimitMiddleware).forRoutes('*');
  }
}
