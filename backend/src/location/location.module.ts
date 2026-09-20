import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CatalogModule } from '../catalog/catalog.module';
import { LocationController } from './location.controller';
import { LocationService } from './location.service';
import { WeatherApiClient } from './weatherapi.client';

@Module({
  imports: [CatalogModule, ConfigModule],
  controllers: [LocationController],
  providers: [LocationService, WeatherApiClient],
  exports: [LocationService],
})
export class LocationModule {}
