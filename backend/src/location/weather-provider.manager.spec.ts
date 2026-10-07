import { BadRequestException } from '@nestjs/common';
import { WeatherProviderError } from './weather-provider';
import { WeatherProviderManager } from './weather-provider.manager';

const weather = {
  location: { lat: 16.0544, lng: 108.2022 },
  date: '2026-09-20',
  timezone: 'Asia/Ho_Chi_Minh',
  condition: 'clear' as const,
  temperatureC: 30,
  precipitationProbability: 0,
  fetchedAt: '2026-09-20T00:00:00.000Z',
};

describe('WeatherProviderManager', () => {
  const prisma = {
    systemSetting: { findUnique: jest.fn(), upsert: jest.fn() },
  };
  const config = { get: jest.fn() };
  const openMeteo = {
    id: 'OPEN_METEO',
    configured: true,
    getWeather: jest.fn(),
    healthCheck: jest.fn(),
  };
  const weatherApi = {
    id: 'WEATHER_API',
    configured: true,
    getWeather: jest.fn(),
    healthCheck: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.systemSetting.findUnique.mockResolvedValue(null);
    config.get.mockReturnValue(undefined);
  });

  function manager() {
    return new WeatherProviderManager(
      prisma as never,
      config as never,
      openMeteo as never,
      weatherApi as never
    );
  }

  it('defaults to Open-Meteo with WeatherAPI fallback', async () => {
    await expect(manager().getConfiguration()).resolves.toEqual({
      activeProvider: 'OPEN_METEO',
      fallbackEnabled: true,
      fallbackProvider: 'WEATHER_API',
    });
  });

  it('loads and persists configuration through system_settings', async () => {
    prisma.systemSetting.findUnique.mockResolvedValue({
      value: {
        activeProvider: 'WEATHER_API',
        fallbackEnabled: true,
        fallbackProvider: 'OPEN_METEO',
      },
    });
    const service = manager();
    await expect(service.getConfiguration()).resolves.toMatchObject({
      activeProvider: 'WEATHER_API',
    });

    prisma.systemSetting.upsert.mockResolvedValue({ updatedAt: new Date('2026-09-20T01:00:00Z') });
    const saved = await service.updateConfiguration(
      { activeProvider: 'OPEN_METEO', fallbackEnabled: true, fallbackProvider: 'WEATHER_API' },
      '00000000-0000-0000-0000-000000000001'
    );
    expect(saved.activeProvider).toBe('OPEN_METEO');
    expect(prisma.systemSetting.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key: 'weather.provider.config' } })
    );
  });

  it('falls back only for provider failures', async () => {
    openMeteo.getWeather.mockRejectedValue(new WeatherProviderError('down'));
    weatherApi.getWeather.mockResolvedValue(weather);
    const result = await manager().getWeather(weather.location, weather.date, {
      activeProvider: 'OPEN_METEO',
      fallbackEnabled: true,
      fallbackProvider: 'WEATHER_API',
    });
    expect(result.providerUsed).toBe('WEATHER_API');
    expect(result.fallbackUsed).toBe(true);
  });

  it('does not fallback when disabled', async () => {
    openMeteo.getWeather.mockRejectedValue(new WeatherProviderError('down'));
    await expect(
      manager().getWeather(weather.location, weather.date, {
        activeProvider: 'OPEN_METEO',
        fallbackEnabled: false,
        fallbackProvider: 'WEATHER_API',
      })
    ).rejects.toThrow('down');
    expect(weatherApi.getWeather).not.toHaveBeenCalled();
  });

  it('checks each provider independently', async () => {
    openMeteo.healthCheck.mockResolvedValue({
      provider: 'OPEN_METEO',
      configured: true,
      status: 'HEALTHY',
      checkedAt: '2026-09-20T00:00:00Z',
    });
    weatherApi.healthCheck.mockResolvedValue({
      provider: 'WEATHER_API',
      configured: false,
      status: 'MISSING',
      checkedAt: '2026-09-20T00:00:00Z',
    });
    const result = await manager().statuses(weather.location, weather.date);
    expect(result.map((item) => item.status)).toEqual(['HEALTHY', 'MISSING']);
  });

  it('rejects identical active and fallback providers', async () => {
    prisma.systemSetting.upsert.mockResolvedValue({ updatedAt: new Date() });
    await expect(
      manager().updateConfiguration(
        { activeProvider: 'OPEN_METEO', fallbackEnabled: true, fallbackProvider: 'OPEN_METEO' },
        '00000000-0000-0000-0000-000000000001'
      )
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
