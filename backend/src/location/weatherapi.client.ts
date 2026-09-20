import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Coordinates } from './location.types';

type WeatherApiResponse = {
  location?: { tz_id?: string };
  current?: {
    temp_c?: number;
    feelslike_c?: number;
    humidity?: number;
    wind_kph?: number;
    condition?: { text?: string; icon?: string };
  };
  forecast?: { forecastday?: Array<{ date?: string; day?: { daily_chance_of_rain?: number; condition?: { text?: string; icon?: string } } }> };
};

@Injectable()
export class WeatherApiClient {
  private readonly apiKey: string | undefined;
  private readonly baseUrl: string;

  constructor(private readonly config: ConfigService) {
    this.apiKey = this.config.get<string>('WEATHER_API_KEY');
    this.baseUrl = this.config.get<string>('WEATHER_API_BASE_URL') ?? 'https://api.weatherapi.com/v1';
  }

  get enabled(): boolean {
    return Boolean(this.apiKey);
  }

  async forecast(location: Coordinates, date: string): Promise<WeatherApiResponse> {
    if (!this.apiKey) throw new ServiceUnavailableException('Weather provider is not configured.');
    const url = new URL(`${this.baseUrl.replace(/\/$/, '')}/forecast.json`);
    url.searchParams.set('key', this.apiKey);
    url.searchParams.set('q', `${location.lat},${location.lng}`);
    url.searchParams.set('days', '14');
    url.searchParams.set('dt', date);
    url.searchParams.set('aqi', 'no');
    url.searchParams.set('alerts', 'no');
    url.searchParams.set('lang', 'vi');

    let response: Response;
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(8_000) });
    } catch {
      throw new ServiceUnavailableException('Weather provider is unavailable.');
    }
    if (!response.ok) throw new ServiceUnavailableException(`Weather provider returned HTTP ${response.status}.`);
    return (await response.json()) as WeatherApiResponse;
  }
}
