import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { WeatherProviderError } from './weather-provider';
import { WeatherService } from './weather.service';

describe('WeatherService', () => {
  const configuration = {
    activeProvider: 'OPEN_METEO' as const,
    fallbackEnabled: true,
    fallbackProvider: 'WEATHER_API' as const,
  };
  const manager = {
    getConfiguration: jest.fn().mockResolvedValue(configuration),
    cacheKey: jest.fn().mockReturnValue('OPEN_METEO:true:WEATHER_API'),
    getWeather: jest.fn(),
  };

  beforeEach(() => jest.clearAllMocks());

  it('caches normalized provider responses with provider metadata', async () => {
    manager.getConfiguration.mockResolvedValue(configuration);
    manager.cacheKey.mockReturnValue('OPEN_METEO:true:WEATHER_API');
    manager.getWeather.mockResolvedValue({
      location: { lat: 16.0544, lng: 108.2022 },
      date: '2026-09-20',
      timezone: 'Asia/Ho_Chi_Minh',
      condition: 'clear',
      temperatureC: 30,
      precipitationProbability: 0,
      fetchedAt: new Date().toISOString(),
      providerUsed: 'OPEN_METEO',
      fallbackUsed: false,
    });
    const service = new WeatherService(manager as never);
    const first = await service.weather({ lat: 16.0544, lng: 108.2022 }, '2026-09-20');
    const second = await service.weather({ lat: 16.0544, lng: 108.2022 }, '2026-09-20');
    expect(first.cache.hit).toBe(false);
    expect(second.cache.hit).toBe(true);
    expect(manager.getWeather).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid input before calling a provider', async () => {
    const service = new WeatherService(manager as never);
    await expect(service.weather({ lat: 190, lng: 108 }, '2026-09-20')).rejects.toBeInstanceOf(
      BadRequestException
    );
    await expect(service.weather({ lat: 16, lng: 108 }, '2026-02-30')).rejects.toBeInstanceOf(
      BadRequestException
    );
    expect(manager.getWeather).not.toHaveBeenCalled();
  });

  it('returns a safe unavailable error when providers fail', async () => {
    manager.getConfiguration.mockResolvedValue(configuration);
    manager.cacheKey.mockReturnValue('OPEN_METEO:true:WEATHER_API');
    manager.getWeather.mockRejectedValue(new WeatherProviderError('provider detail'));
    const service = new WeatherService(manager as never);
    await expect(service.weather({ lat: 16, lng: 108 }, '2026-09-20')).rejects.toBeInstanceOf(
      ServiceUnavailableException
    );
  });
});
