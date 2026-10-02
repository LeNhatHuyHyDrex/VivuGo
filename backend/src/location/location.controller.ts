import { Controller, Get, Query } from '@nestjs/common';
import { LocationService } from './location.service';

@Controller()
export class LocationController {
  constructor(private readonly locationService: LocationService) {}

  @Get('map/markers')
  markers(
    @Query('lat') lat = '16.0544',
    @Query('lng') lng = '108.2022',
    @Query('radius_km') radiusKm = '10',
  ) {
    return { data: this.locationService.markers({ lat: Number(lat), lng: Number(lng) }, Number(radiusKm)) };
  }

  @Get('weather')
  async weather(
    @Query('lat') lat = '16.0544',
    @Query('lng') lng = '108.2022',
    @Query('date') date = new Date().toISOString().slice(0, 10),
  ) {
    return { data: await this.locationService.weather({ lat: Number(lat), lng: Number(lng) }, date) };
  }
}
