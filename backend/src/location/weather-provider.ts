import {
  Coordinates,
  NormalizedWeather,
  WeatherProviderId,
  WeatherProviderStatus,
} from './location.types';

export class WeatherProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WeatherProviderError';
  }
}

export interface WeatherProvider {
  readonly id: WeatherProviderId;
  readonly configured: boolean;
  getWeather(location: Coordinates, date: string): Promise<NormalizedWeather>;
  healthCheck(location: Coordinates, date: string): Promise<WeatherProviderStatus>;
}
