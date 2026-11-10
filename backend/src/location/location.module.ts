import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CatalogModule } from '../catalog/catalog.module';
import { LocationController } from './location.controller';
import { LocationService } from './location.service';
import { WeatherApiClient } from './weatherapi.client';
import { OpenMeteoProvider } from './open-meteo.provider';
import { WeatherProviderManager } from './weather-provider.manager';
import { WeatherService } from './weather.service';
import { WeatherAdminController } from './weather-admin.controller';

@Module({
  imports: [forwardRef(() => CatalogModule), ConfigModule],
  controllers: [LocationController, WeatherAdminController],
  providers: [
    LocationService,
    OpenMeteoProvider,
    WeatherApiClient,
    WeatherProviderManager,
    WeatherService,
  ],
  exports: [LocationService, WeatherService, WeatherProviderManager],
})
export class LocationModule {}
