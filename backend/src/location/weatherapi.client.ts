import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Coordinates,
  NormalizedWeather,
  WeatherCondition,
  WeatherProviderStatus,
} from './location.types';
import { WeatherProvider, WeatherProviderError } from './weather-provider';

type WeatherApiResponse = {
  location?: { tz_id?: string };
  current?: {
    temp_c?: number;
    feelslike_c?: number;
    humidity?: number;
    precip_mm?: number;
    wind_kph?: number;
    wind_degree?: number;
    condition?: { text?: string; icon?: string; code?: number };
  };
  forecast?: {
    forecastday?: Array<{
      date?: string;
      day?: {
        mintemp_c?: number;
        maxtemp_c?: number;
        totalprecip_mm?: number;
        daily_chance_of_rain?: number;
        condition?: { text?: string; icon?: string; code?: number };
      };
      astro?: { sunrise?: string; sunset?: string };
    }>;
  };
};

export function normalizeWeatherApiCondition(code: number | undefined): WeatherCondition {
  if (code === 1000) return 'clear';
  if (code === 1003) return 'partly_cloudy';
  if (code === 1006 || code === 1009) return 'cloudy';
  if (code === 1030 || code === 1135 || code === 1147) return 'fog';
  if (code !== undefined && [1150, 1153, 1168, 1171].includes(code)) return 'drizzle';
  if (
    code !== undefined &&
    [1063, 1180, 1183, 1186, 1189, 1192, 1195, 1198, 1201, 1240, 1243, 1246].includes(code)
  )
    return 'rain';
  if (
    code !== undefined &&
    [
      1066, 1069, 1072, 1114, 1117, 1204, 1207, 1210, 1213, 1216, 1219, 1222, 1225, 1237, 1249,
      1252, 1255, 1258, 1261, 1264,
    ].includes(code)
  )
    return 'snow';
  if (code !== undefined && [1273, 1276, 1279, 1282].includes(code)) return 'thunderstorm';
  return 'unknown';
}

@Injectable()
export class WeatherApiClient implements WeatherProvider {
  readonly id = 'WEATHER_API' as const;
  private readonly apiKey: string | undefined;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(config: ConfigService) {
    this.apiKey = config.get<string>('WEATHER_API_KEY');
    this.baseUrl = config.get<string>('WEATHER_API_BASE_URL') ?? 'https://api.weatherapi.com/v1';
    this.timeoutMs = Number(config.get<string>('WEATHER_TIMEOUT_MS') ?? 8000);
  }

  get configured(): boolean {
    return Boolean(this.apiKey);
  }

  get enabled(): boolean {
    return this.configured;
  }

  async getWeather(location: Coordinates, date: string): Promise<NormalizedWeather> {
    if (!this.apiKey) throw new WeatherProviderError('WeatherAPI is not configured.');
    const url = new URL(`${this.baseUrl.replace(/\/$/, '')}/forecast.json`);
    url.searchParams.set('key', this.apiKey);
    url.searchParams.set('q', `${location.lat},${location.lng}`);
    url.searchParams.set('days', '14');
    url.searchParams.set('dt', date);
    url.searchParams.set('aqi', 'no');
    url.searchParams.set('alerts', 'no');
    url.searchParams.set('lang', 'vi');

    const data = await this.request(url);
    const forecast = data.forecast?.forecastday?.find((item) => item.date === date);
    const current = data.current;
    if (!current?.condition || typeof current.temp_c !== 'number') {
      throw new WeatherProviderError('WeatherAPI returned an incomplete response.');
    }

    return {
      location,
      date,
      timezone: data.location?.tz_id ?? 'Asia/Ho_Chi_Minh',
      condition: normalizeWeatherApiCondition(
        current.condition.code ?? forecast?.day?.condition?.code
      ),
      conditionText: current.condition.text,
      conditionIconUrl: current.condition.icon,
      temperatureC: current.temp_c,
      feelsLikeC: current.feelslike_c,
      humidity: current.humidity,
      precipitationMm: current.precip_mm ?? forecast?.day?.totalprecip_mm,
      precipitationProbability: forecast?.day?.daily_chance_of_rain ?? 0,
      windKph: current.wind_kph,
      windDirectionDegrees: current.wind_degree,
      minTemperatureC: forecast?.day?.mintemp_c,
      maxTemperatureC: forecast?.day?.maxtemp_c,
      sunrise: forecast?.astro?.sunrise,
      sunset: forecast?.astro?.sunset,
      fetchedAt: new Date().toISOString(),
    };
  }

  async forecast(location: Coordinates, date: string): Promise<WeatherApiResponse> {
    if (!this.apiKey) throw new WeatherProviderError('WeatherAPI is not configured.');
    const url = new URL(`${this.baseUrl.replace(/\/$/, '')}/forecast.json`);
    url.searchParams.set('key', this.apiKey);
    url.searchParams.set('q', `${location.lat},${location.lng}`);
    url.searchParams.set('days', '14');
    url.searchParams.set('dt', date);
    url.searchParams.set('aqi', 'no');
    url.searchParams.set('alerts', 'no');
    url.searchParams.set('lang', 'vi');
    return this.request(url);
  }

  async healthCheck(location: Coordinates, date: string): Promise<WeatherProviderStatus> {
    if (!this.configured)
      return {
        provider: this.id,
        configured: false,
        status: 'MISSING',
        checkedAt: new Date().toISOString(),
        reason: 'WEATHER_API_KEY is missing.',
      };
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

  private async request(url: URL): Promise<WeatherApiResponse> {
    let response: Response;
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(this.timeoutMs) });
    } catch {
      throw new WeatherProviderError('WeatherAPI is unavailable.');
    }
    if (!response.ok)
      throw new WeatherProviderError(`WeatherAPI returned HTTP ${response.status}.`);
    try {
      return (await response.json()) as WeatherApiResponse;
    } catch {
      throw new WeatherProviderError('WeatherAPI returned invalid JSON.');
    }
  }
}
