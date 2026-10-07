import { GUARDS_METADATA } from '@nestjs/common/constants';
import { PERMISSIONS_METADATA_KEY } from '../auth/auth.types';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { WeatherAdminController } from './weather-admin.controller';

describe('WeatherAdminController security', () => {
  it('requires Firebase authentication and admin permissions', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, WeatherAdminController) as unknown[];
    expect(guards).toContain(FirebaseAuthGuard);
    expect(
      Reflect.getMetadata(PERMISSIONS_METADATA_KEY, WeatherAdminController.prototype.update)
    ).toEqual(['settings.manage.global']);
    expect(
      Reflect.getMetadata(PERMISSIONS_METADATA_KEY, WeatherAdminController.prototype.status)
    ).toEqual(['integration.read.global']);
  });

  it('returns configuration without provider credentials', async () => {
    const manager = {
      getConfiguration: jest
        .fn()
        .mockResolvedValue({
          activeProvider: 'OPEN_METEO',
          fallbackEnabled: true,
          fallbackProvider: 'WEATHER_API',
        }),
    };
    const controller = new WeatherAdminController(manager as never, {} as never);
    const response = await controller.configuration();
    expect(JSON.stringify(response)).not.toMatch(/api[_-]?key|secret/i);
  });
});
