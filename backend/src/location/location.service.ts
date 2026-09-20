import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { CatalogService } from '../catalog/catalog.service';
import { Coordinates, MapMarkersResponse, WeatherResponse } from './location.types';
import { WeatherApiClient } from './weatherapi.client';

type CacheEntry<T> = { value: T; expiresAt: number; staleUntil: number };

@Injectable()
export class LocationService {
  private readonly cache = new Map<string, CacheEntry<unknown>>();
  private readonly markerTtlMs = 60_000;
  private readonly weatherTtlMs = 15 * 60_000;
  private readonly staleWindowMs = 30 * 60_000;

  constructor(
    private readonly catalogService: CatalogService,
    private readonly weatherApi: WeatherApiClient,
  ) {}

  markers(center: Coordinates, radiusKm = 10): MapMarkersResponse {
    this.assertCoordinates(center);
    const key = `markers:${center.lat.toFixed(3)}:${center.lng.toFixed(3)}:${radiusKm}`;
    const cached = this.getCached<MapMarkersResponse>(key);
    if (cached) return { ...cached.value, cache: { ...cached.value.cache, hit: true, stale: cached.stale } };

    const items = this.catalogService.list({ city: 'Đà Nẵng', limit: 50 }).data;
    const response: MapMarkersResponse = {
      provider: 'TENCENT_MAPS_PROXY',
      data: items.map((item) => ({ id: item.id, position: { lat: item.location.lat, lng: item.location.lng }, title: item.name, bookable: item.cta.canBook, sourceFreshness: item.provenance.source.freshness })),
      generatedAt: new Date().toISOString(),
      cache: { hit: false, stale: false, ttlSeconds: this.markerTtlMs / 1000 },
    };
    this.setCached(key, response, this.markerTtlMs);
    return response;
  }

  async weather(location: Coordinates, date: string): Promise<WeatherResponse> {
    this.assertCoordinates(location);
    this.assertDate(date);
    const key = `weather:${location.lat.toFixed(3)}:${location.lng.toFixed(3)}:${date}`;
    const cached = this.getCached<WeatherResponse>(key);
    if (cached) return { ...cached.value, cache: { ...cached.value.cache, hit: true, stale: cached.stale }, freshness: cached.stale ? 'STALE' : cached.value.freshness };

    let response: WeatherResponse;
    try {
      response = this.weatherApi.enabled ? await this.fromWeatherApi(location, date) : this.demoWeather(location, date);
    } catch (error) {
      const stale = this.getCached<WeatherResponse>(key);
      if (stale) return { ...stale.value, freshness: 'STALE', cache: { ...stale.value.cache, hit: true, stale: true } };
      if (error instanceof ServiceUnavailableException) throw error;
      throw new ServiceUnavailableException('Weather provider is unavailable.');
    }
    this.setCached(key, response, this.weatherTtlMs);
    return response;
  }

  clearCache(): void { this.cache.clear(); }

  private async fromWeatherApi(location: Coordinates, date: string): Promise<WeatherResponse> {
    const data = await this.weatherApi.forecast(location, date);
    const day = data.forecast?.forecastday?.find((item) => item.date === date)?.day;
    const current = data.current;
    if (!current?.condition?.text || typeof current.temp_c !== 'number') throw new ServiceUnavailableException('Weather provider response is incomplete.');
    return {
      location, date, timezone: data.location?.tz_id ?? 'Asia/Ho_Chi_Minh', condition: current.condition.text,
      conditionIconUrl: current.condition.icon, temperatureC: current.temp_c, feelsLikeC: current.feelslike_c,
      precipitationProbability: day?.daily_chance_of_rain ?? 0, humidity: current.humidity, windKph: current.wind_kph,
      source: 'WEATHER_PROVIDER', freshness: 'FRESH', fetchedAt: new Date().toISOString(),
      cache: { hit: false, stale: false, ttlSeconds: this.weatherTtlMs / 1000 },
    };
  }

  private demoWeather(location: Coordinates, date: string): WeatherResponse {
    return { location, date, timezone: 'Asia/Ho_Chi_Minh', condition: 'partly_cloudy', temperatureC: 29, precipitationProbability: 20, source: 'DEMO_ADAPTER', freshness: 'FRESH', fetchedAt: new Date().toISOString(), cache: { hit: false, stale: false, ttlSeconds: this.weatherTtlMs / 1000 } };
  }

  private assertDate(date: string): void {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) throw new ServiceUnavailableException('Weather date must use YYYY-MM-DD.');
  }

  private assertCoordinates(value: Coordinates): void {
    if (!Number.isFinite(value.lat) || !Number.isFinite(value.lng) || value.lat < -90 || value.lat > 90 || value.lng < -180 || value.lng > 180) throw new ServiceUnavailableException('Coordinates are outside the valid range.');
  }
  private setCached<T>(key: string, value: T, ttlMs: number): void { const now = Date.now(); this.cache.set(key, { value, expiresAt: now + ttlMs, staleUntil: now + ttlMs + this.staleWindowMs }); }
  private getCached<T>(key: string): { value: T; stale: boolean } | undefined { const entry = this.cache.get(key) as CacheEntry<T> | undefined; if (!entry) return undefined; const now = Date.now(); if (now > entry.staleUntil) { this.cache.delete(key); return undefined; } return { value: entry.value, stale: now > entry.expiresAt }; }
}
