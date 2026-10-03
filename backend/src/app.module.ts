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
import { NotificationModule } from './notifications/notification.module';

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
    NotificationModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware, RateLimitMiddleware).forRoutes('*');
  }
}

