export type LocationProvider = 'TENCENT_MAPS_PROXY';
export type LocationErrorCode = 'PERMISSION_DENIED' | 'GPS_DISABLED' | 'QUOTA_EXCEEDED' | 'TIMEOUT' | 'PROVIDER_UNAVAILABLE';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface MapMarker {
  id: string;
  position: Coordinates;
  title: string;
  bookable: boolean;
  sourceFreshness: 'FRESH' | 'STALE' | 'UNKNOWN';
}

export interface MapMarkersResponse {
  provider: LocationProvider;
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
  conditionIconUrl?: string;
  temperatureC: number;
  feelsLikeC?: number;
  precipitationProbability: number;
  humidity?: number;
  windKph?: number;
  source: 'DEMO_ADAPTER' | 'WEATHER_PROVIDER';
  freshness: 'FRESH' | 'STALE' | 'UNAVAILABLE';
  fetchedAt: string;
  cache: { hit: boolean; stale: boolean; ttlSeconds: number };
}

export interface LocationFailure {
  code: LocationErrorCode;
  message: string;
  retryable: boolean;
}
