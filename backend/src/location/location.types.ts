import type { CatalogEntityType } from '../catalog/catalog.types';

/**
 * A map provider is only "configured" when a tile/JS SDK provider is selected
 * through `MAP_PROVIDER`. `NONE` is the honest default for local development:
 * the backend still serves real catalog markers, but no provider basemap can be
 * rendered, so clients must surface that limitation instead of faking a map.
 */
export type MapProviderId = 'NONE' | 'GOOGLE_MAPS';
export type LocationErrorCode =
  'PERMISSION_DENIED' | 'GPS_DISABLED' | 'QUOTA_EXCEEDED' | 'TIMEOUT' | 'PROVIDER_UNAVAILABLE';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface MapBoundingBox {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}

export interface MapMarkerQuery {
  center: Coordinates;
  q?: string;
  radiusKm?: number;
  bbox?: MapBoundingBox;
  type?: CatalogEntityType;
  bookableOnly?: boolean;
  limit?: number;
}

export interface MapAppliedFilters {
  type?: CatalogEntityType;
  bookableOnly: boolean;
  radiusKm?: number;
  bbox?: MapBoundingBox;
}

export interface MapMarker {
  id: string;
  slug: string;
  type: CatalogEntityType;
  position: Coordinates;
  title: string;
  bookable: boolean;
  sourceFreshness: 'FRESH' | 'STALE' | 'UNKNOWN';
}

export interface MapMarkersResponse {
  provider: MapProviderId;
  /** False when no tile/JS provider is selected — clients must state the limitation. */
  providerConfigured: boolean;
  bounds: MapBoundingBox;
  appliedFilters: MapAppliedFilters;
  data: MapMarker[];
  generatedAt: string;
  cache: { hit: boolean; stale: boolean; ttlSeconds: number };
}

export interface WeatherRequest {
  location: Coordinates;
  date: string;
}

export interface WeatherResponse {
  location: Coordinates;
  date: string;
  timezone: string;
  condition: string;
  conditionText?: string;
  conditionIconUrl?: string;
  temperatureC: number;
  feelsLikeC?: number;
  minTemperatureC?: number;
  maxTemperatureC?: number;
  precipitationMm?: number;
  precipitationProbability: number;
  humidity?: number;
  windKph?: number;
  windDirectionDegrees?: number;
  sunrise?: string;
  sunset?: string;
  source: 'DEMO_ADAPTER' | 'WEATHER_PROVIDER';
  providerUsed?: WeatherProviderId;
  fallbackUsed?: boolean;
  freshness: 'FRESH' | 'STALE' | 'UNAVAILABLE';
  fetchedAt: string;
  cache: { hit: boolean; stale: boolean; ttlSeconds: number };
}

export type WeatherProviderId = 'OPEN_METEO' | 'WEATHER_API';

export type WeatherCondition =
  | 'clear'
  | 'partly_cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'showers'
  | 'thunderstorm'
  | 'unknown';

export interface NormalizedWeather {
  location: Coordinates;
  date: string;
  timezone: string;
  condition: WeatherCondition;
  conditionText?: string;
  conditionIconUrl?: string;
  temperatureC: number;
  feelsLikeC?: number;
  minTemperatureC?: number;
  maxTemperatureC?: number;
  precipitationMm?: number;
  precipitationProbability: number;
  humidity?: number;
  windKph?: number;
  windDirectionDegrees?: number;
  sunrise?: string;
  sunset?: string;
  fetchedAt: string;
}

export interface WeatherProviderConfiguration {
  activeProvider: WeatherProviderId;
  fallbackEnabled: boolean;
  fallbackProvider: WeatherProviderId;
  updatedAt?: string;
}

export interface WeatherProviderStatus {
  provider: WeatherProviderId;
  configured: boolean;
  status: 'HEALTHY' | 'UNAVAILABLE' | 'MISSING';
  responseTimeMs?: number;
  checkedAt: string;
  reason?: string;
}

export interface LocationFailure {
  code: LocationErrorCode;
  message: string;
  retryable: boolean;
}
