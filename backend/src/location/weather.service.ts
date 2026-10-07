import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { Coordinates, WeatherResponse } from './location.types';
import { WeatherProviderError } from './weather-provider';
import { WeatherProviderManager } from './weather-provider.manager';

type CacheEntry = { value: WeatherResponse; expiresAt: number; staleUntil: number };

@Injectable()
export class WeatherService {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly ttlMs = 15 * 60_000;
  private readonly staleWindowMs = 30 * 60_000;

  constructor(private readonly manager: WeatherProviderManager) {}

  async weather(location: Coordinates, date: string): Promise<WeatherResponse> {
    this.assertCoordinates(location);
    this.assertDate(date);
    const configuration = await this.manager.getConfiguration();
    const key = `weather:${this.manager.cacheKey(configuration)}:${location.lat.toFixed(3)}:${location.lng.toFixed(3)}:${date}`;
    const cached = this.getCached(key);
    if (cached && !cached.stale) return this.asCached(cached.value, false);

    try {
      const result = await this.manager.getWeather(location, date, configuration);
      const response: WeatherResponse = {
        location: result.location,
        date: result.date,
        timezone: result.timezone,
        condition: result.condition,
        conditionText: result.conditionText,
        conditionIconUrl: result.conditionIconUrl,
        temperatureC: result.temperatureC,
        feelsLikeC: result.feelsLikeC,
        minTemperatureC: result.minTemperatureC,
        maxTemperatureC: result.maxTemperatureC,
        precipitationMm: result.precipitationMm,
        precipitationProbability: result.precipitationProbability,
        humidity: result.humidity,
        windKph: result.windKph,
        windDirectionDegrees: result.windDirectionDegrees,
        sunrise: result.sunrise,
        sunset: result.sunset,
        source: 'WEATHER_PROVIDER',
        providerUsed: result.providerUsed,
        fallbackUsed: result.fallbackUsed,
        freshness: 'FRESH',
        fetchedAt: result.fetchedAt,
        cache: { hit: false, stale: false, ttlSeconds: this.ttlMs / 1000 },
      };
      this.setCached(key, response);
      return response;
    } catch (error) {
      if (cached) return this.asCached(cached.value, true);
      if (error instanceof WeatherProviderError) {
        throw new ServiceUnavailableException('Weather information is temporarily unavailable.');
      }
      throw error;
    }
  }

  clearCache(): void {
    this.cache.clear();
  }

  private asCached(value: WeatherResponse, stale: boolean): WeatherResponse {
    return {
      ...value,
      freshness: stale ? 'STALE' : value.freshness,
      cache: { ...value.cache, hit: true, stale },
    };
  }

  private setCached(key: string, value: WeatherResponse): void {
    const now = Date.now();
    this.cache.set(key, {
      value,
      expiresAt: now + this.ttlMs,
      staleUntil: now + this.ttlMs + this.staleWindowMs,
    });
  }

  private getCached(key: string): { value: WeatherResponse; stale: boolean } | undefined {
    const entry = this.cache.get(key);
    if (!entry) return undefined;
    const now = Date.now();
    if (now > entry.staleUntil) {
      this.cache.delete(key);
      return undefined;
    }
    return { value: entry.value, stale: now > entry.expiresAt };
  }

  private assertDate(date: string): void {
    const parsed = new Date(`${date}T00:00:00Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(parsed.valueOf()) ||
      parsed.toISOString().slice(0, 10) !== date
    ) {
      throw new BadRequestException('Weather date must use a valid YYYY-MM-DD value.');
    }
  }

  private assertCoordinates(value: Coordinates): void {
    if (
      !Number.isFinite(value.lat) ||
      !Number.isFinite(value.lng) ||
      value.lat < -90 ||
      value.lat > 90 ||
      value.lng < -180 ||
      value.lng > 180
    ) {
      throw new BadRequestException('Coordinates are outside the valid range.');
    }
  }
}
