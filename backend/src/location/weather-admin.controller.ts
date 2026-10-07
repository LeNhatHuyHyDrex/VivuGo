import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { WeatherProviderId } from './location.types';
import { UpdateWeatherConfigurationDto, WeatherHealthQueryDto } from './weather-admin.dto';
import { WeatherProviderManager } from './weather-provider.manager';
import { WeatherService } from './weather.service';

@ApiTags('admin-weather')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('admin/weather')
export class WeatherAdminController {
  constructor(
    private readonly manager: WeatherProviderManager,
    private readonly weather: WeatherService
  ) {}

  @Get('config')
  @RequirePermissions('settings.manage.global')
  async configuration() {
    return { data: await this.manager.getConfiguration(true) };
  }

  @Patch('config')
  @RequirePermissions('settings.manage.global')
  async update(
    @Body() body: UpdateWeatherConfigurationDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    const data = await this.manager.updateConfiguration(body, user.id);
    this.weather.clearCache();
    return { data };
  }

  @Get('status')
  @RequirePermissions('integration.read.global')
  async status(@Query() query: WeatherHealthQueryDto) {
    const date = query.date ?? new Date().toISOString().slice(0, 10);
    return { data: await this.manager.statuses({ lat: query.lat, lng: query.lng }, date) };
  }

  @Post('providers/:provider/test')
  @RequirePermissions('integration.read.global')
  async test(@Param('provider') provider: WeatherProviderId, @Body() body: WeatherHealthQueryDto) {
    const date = body.date ?? new Date().toISOString().slice(0, 10);
    return {
      data: await this.manager.testProvider(provider, { lat: body.lat, lng: body.lng }, date),
    };
  }
}
