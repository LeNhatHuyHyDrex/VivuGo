import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { CatalogEntityType } from '../catalog/catalog.types';
import { LocationService } from './location.service';
import { MapBoundingBox } from './location.types';
import { WeatherService } from './weather.service';

function toNumber(value: string | undefined, field: string): number | undefined {
  if (value === undefined || value.trim() === '') return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new BadRequestException(`${field} must be a number.`);
  return parsed;
}

function toBoundingBox(
  minLat?: string,
  minLng?: string,
  maxLat?: string,
  maxLng?: string
): MapBoundingBox | undefined {
  if ([minLat, minLng, maxLat, maxLng].some((value) => value === undefined)) return undefined;
  return {
    minLat: toNumber(minLat, 'min_lat')!,
    minLng: toNumber(minLng, 'min_lng')!,
    maxLat: toNumber(maxLat, 'max_lat')!,
    maxLng: toNumber(maxLng, 'max_lng')!,
  };
}

@Controller()
export class LocationController {
  constructor(
    private readonly locationService: LocationService,
    private readonly weatherService: WeatherService
  ) {}

  @Get('map/markers')
  markers(
    @Query('lat') lat = '16.0544',
    @Query('lng') lng = '108.2022',
    @Query('radius_km') radiusKm?: string,
    @Query('min_lat') minLat?: string,
    @Query('min_lng') minLng?: string,
    @Query('max_lat') maxLat?: string,
    @Query('max_lng') maxLng?: string,
    @Query('type') type?: CatalogEntityType,
    @Query('bookable_only') bookableOnly?: string,
    @Query('limit') limit?: string,
    @Query('q') q?: string
  ) {
    return this.locationService.markers({
      center: { lat: toNumber(lat, 'lat')!, lng: toNumber(lng, 'lng')! },
      ...(q?.trim() ? { q: q.trim() } : {}),
      radiusKm: toNumber(radiusKm, 'radius_km'),
      bbox: toBoundingBox(minLat, minLng, maxLat, maxLng),
      type,
      bookableOnly: bookableOnly === 'true',
      limit: toNumber(limit, 'limit'),
    });
  }

  @Get('weather')
  async weather(
    @Query('lat') lat = '16.0544',
    @Query('lng') lng = '108.2022',
    @Query('date') date = new Date().toISOString().slice(0, 10)
  ) {
    return this.weatherService.weather({ lat: Number(lat), lng: Number(lng) }, date);
  }
}
