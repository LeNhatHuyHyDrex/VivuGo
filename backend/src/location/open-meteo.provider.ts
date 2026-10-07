import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Coordinates,
  NormalizedWeather,
  WeatherCondition,
  WeatherProviderStatus,
} from './location.types';
import { WeatherProvider, WeatherProviderError } from './weather-provider';

type OpenMeteoResponse = {
  timezone?: string;
  current?: {
    temperature_2m?: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    precipitation?: number;
    weather_code?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
  };
  daily?: {
    time?: string[];
    weather_code?: number[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_probability_max?: number[];
    sunrise?: string[];
    sunset?: string[];
  };
};

export function normalizeOpenMeteoCode(code: number | undefined): WeatherCondition {
  if (code === 0) return 'clear';
  if (code === 1 || code === 2) return 'partly_cloudy';
  if (code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code !== undefined && code >= 51 && code <= 57) return 'drizzle';
  if (code !== undefined && code >= 61 && code <= 67) return 'rain';
  if (code !== undefined && code >= 71 && code <= 77) return 'snow';
  if (code !== undefined && code >= 80 && code <= 86) return 'showers';
  if (code !== undefined && code >= 95 && code <= 99) return 'thunderstorm';
  return 'unknown';
}

@Injectable()
export class OpenMeteoProvider implements WeatherProvider {
  readonly id = 'OPEN_METEO' as const;
  readonly configured = true;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(config: ConfigService) {
    this.baseUrl = config.get<string>('OPEN_METEO_BASE_URL') ?? 'https://api.open-meteo.com/v1';
    this.timeoutMs = Number(config.get<string>('WEATHER_TIMEOUT_MS') ?? 8000);
  }

  async getWeather(location: Coordinates, date: string): Promise<NormalizedWeather> {
    const url = new URL(`${this.baseUrl.replace(/\/$/, '')}/forecast`);
    url.searchParams.set('latitude', String(location.lat));
    url.searchParams.set('longitude', String(location.lng));
    url.searchParams.set(
      'current',
      'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m'
    );
    url.searchParams.set(
      'daily',
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset'
    );
    url.searchParams.set('timezone', 'auto');
    url.searchParams.set('start_date', date);
    url.searchParams.set('end_date', date);

    const data = await this.request(url);
    const index = data.daily?.time?.indexOf(date) ?? -1;
    const current = data.current;
    if (!current || typeof current.temperature_2m !== 'number') {
      throw new WeatherProviderError('Open-Meteo returned an incomplete response.');
    }

    return {
      location,
      date,
      timezone: data.timezone ?? 'Asia/Ho_Chi_Minh',
      condition: normalizeOpenMeteoCode(current.weather_code ?? data.daily?.weather_code?.[index]),
      temperatureC: current.temperature_2m,
      feelsLikeC: current.apparent_temperature,
      humidity: current.relative_humidity_2m,
      precipitationMm: current.precipitation,
      precipitationProbability: data.daily?.precipitation_probability_max?.[index] ?? 0,
      windKph: current.wind_speed_10m,
      windDirectionDegrees: current.wind_direction_10m,
      minTemperatureC: data.daily?.temperature_2m_min?.[index],
      maxTemperatureC: data.daily?.temperature_2m_max?.[index],
      sunrise: data.daily?.sunrise?.[index],
      sunset: data.daily?.sunset?.[index],
      fetchedAt: new Date().toISOString(),
    };
  }

  async healthCheck(location: Coordinates, date: string): Promise<WeatherProviderStatus> {
    const started = Date.now();
    try {
      await this.getWeather(location, date);
      return {
        provider: this.id,
        configured: true,
        status: 'HEALTHY',
        responseTimeMs: Date.now() - started,
        checkedAt: new Date().toISOString(),
      };
    } catch (error) {
      return {
        provider: this.id,
        configured: true,
        status: 'UNAVAILABLE',
        responseTimeMs: Date.now() - started,
        checkedAt: new Date().toISOString(),
        reason: error instanceof Error ? error.message : 'Provider unavailable.',
      };
    }
  }

  private async request(url: URL): Promise<OpenMeteoResponse> {
    let response: Response;
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(this.timeoutMs) });
    } catch {
      throw new WeatherProviderError('Open-Meteo is unavailable.');
    }
    if (!response.ok)
      throw new WeatherProviderError(`Open-Meteo returned HTTP ${response.status}.`);
    try {
      return (await response.json()) as OpenMeteoResponse;
    } catch {
      throw new WeatherProviderError('Open-Meteo returned invalid JSON.');
    }
  }
}
