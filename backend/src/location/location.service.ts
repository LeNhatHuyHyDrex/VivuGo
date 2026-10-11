import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CatalogService } from '../catalog/catalog.service';
import {
  Coordinates,
  MapAppliedFilters,
  MapBoundingBox,
  MapMarker,
  MapMarkerQuery,
  MapMarkersResponse,
  MapProviderId,
} from './location.types';

type CacheEntry<T> = { value: T; expiresAt: number; staleUntil: number };

const DEFAULT_CENTER: Coordinates = { lat: 16.0544, lng: 108.2022 };
const DEFAULT_RADIUS_KM = 10;
const MAP_PROVIDERS: readonly MapProviderId[] = ['NONE', 'GOOGLE_MAPS'];

@Injectable()
export class LocationService {
  private readonly cache = new Map<string, CacheEntry<unknown>>();
  private readonly markerTtlMs = 60_000;
  private readonly staleWindowMs = 30 * 60_000;
  private readonly provider: MapProviderId;
  private readonly providerConfigured: boolean;

  constructor(
    private readonly catalogService: CatalogService,
    @Optional() config?: ConfigService
  ) {
    const selected = (config?.get<string>('MAP_PROVIDER') ?? '').trim().toUpperCase();
    this.provider = MAP_PROVIDERS.includes(selected as MapProviderId)
      ? (selected as MapProviderId)
      : 'NONE';
    // A basemap is only renderable when a real tile/JS provider is selected.
    this.providerConfigured = this.provider !== 'NONE';
  }

  async markers(query: MapMarkerQuery = { center: DEFAULT_CENTER }): Promise<MapMarkersResponse> {
    const center = query.center ?? DEFAULT_CENTER;
    this.assertCoordinates(center);
    const bbox = query.bbox ? this.normalizeBbox(query.bbox) : undefined;
    const radiusKm = bbox ? undefined : (query.radiusKm ?? DEFAULT_RADIUS_KM);
    const limit = Math.min(Math.max(query.limit ?? 50, 1), 50);
    const bookableOnly = Boolean(query.bookableOnly);
    const normalizedSearch = query.q?.trim().toLocaleLowerCase('vi-VN') || '-';
    const key = `markers:${this.provider}:${center.lat.toFixed(3)}:${center.lng.toFixed(3)}:${radiusKm ?? '-'}:${bbox ? this.bboxKey(bbox) : '-'}:${normalizedSearch}:${query.type ?? 'all'}:${bookableOnly}:${limit}`;

    const cached = this.getCached<MapMarkersResponse>(key);
    if (cached)
      return { ...cached.value, cache: { ...cached.value.cache, hit: true, stale: cached.stale } };

    const catalog = await this.catalogService.listPersisted({
      q: query.q,
      type: query.type,
      bookableOnly,
      limit: 50,
    });
    const items = catalog.data
      .filter((item) => {
        const { lat, lng } = item.location;
        if (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng)) return false;
        const point: Coordinates = { lat, lng };
        return bbox ? this.withinBbox(point, bbox) : this.distanceKm(center, point) <= radiusKm!;
      })
      .slice(0, limit);

    const markers = items.map((item): MapMarker => ({
      id: item.id,
      slug: item.slug,
      type: item.type,
      position: { lat: item.location.lat!, lng: item.location.lng! },
      title: item.name,
      bookable: item.cta.canBook,
      sourceFreshness: item.provenance.source.freshness,
    }));

    const appliedFilters: MapAppliedFilters = {
      type: query.type,
      bookableOnly,
      radiusKm,
      bbox,
    };
    const response: MapMarkersResponse = {
      provider: this.provider,
      providerConfigured: this.providerConfigured,
      bounds: bbox ?? this.boundsFor(markers, center, radiusKm ?? DEFAULT_RADIUS_KM),
      appliedFilters,
      data: markers,
      generatedAt: new Date().toISOString(),
      cache: { hit: false, stale: false, ttlSeconds: this.markerTtlMs / 1000 },
    };
    this.setCached(key, response, this.markerTtlMs);
    return response;
  }

  clearCache(): void {
    this.cache.clear();
  }

  private withinBbox(point: Coordinates, bbox: MapBoundingBox): boolean {
    return (
      point.lat >= bbox.minLat &&
      point.lat <= bbox.maxLat &&
      point.lng >= bbox.minLng &&
      point.lng <= bbox.maxLng
    );
  }

  /** Equirectangular approximation — accurate enough for a 10 km discovery radius. */
  private distanceKm(from: Coordinates, to: Coordinates): number {
    const earthRadiusKm = 6371;
    const toRadians = (value: number) => (value * Math.PI) / 180;
    const deltaLat = toRadians(to.lat - from.lat);
    const deltaLng = toRadians(to.lng - from.lng);
    const meanLat = toRadians((from.lat + to.lat) / 2);
    const x = deltaLng * Math.cos(meanLat);
    return Math.sqrt(deltaLat * deltaLat + x * x) * earthRadiusKm;
  }

  private boundsFor(items: MapMarker[], center: Coordinates, radiusKm: number): MapBoundingBox {
    if (items.length === 0) {
      const latDelta = radiusKm / 111;
      const lngDelta = radiusKm / (111 * Math.max(Math.cos((center.lat * Math.PI) / 180), 0.01));
      return {
        minLat: center.lat - latDelta,
        maxLat: center.lat + latDelta,
        minLng: center.lng - lngDelta,
        maxLng: center.lng + lngDelta,
      };
    }
    const lats = items.map((item) => item.position.lat);
    const lngs = items.map((item) => item.position.lng);
    return {
      minLat: Math.min(...lats),
      maxLat: Math.max(...lats),
      minLng: Math.min(...lngs),
      maxLng: Math.max(...lngs),
    };
  }

  private normalizeBbox(bbox: MapBoundingBox): MapBoundingBox {
    const values = [bbox.minLat, bbox.minLng, bbox.maxLat, bbox.maxLng];
    if (values.some((value) => !Number.isFinite(value)))
      throw new BadRequestException('Map bounds must be finite numbers.');
    this.assertCoordinates({ lat: bbox.minLat, lng: bbox.minLng });
    this.assertCoordinates({ lat: bbox.maxLat, lng: bbox.maxLng });
    if (bbox.minLat > bbox.maxLat || bbox.minLng > bbox.maxLng)
      throw new BadRequestException('Map bounds min values must not exceed max values.');
    return bbox;
  }

  private bboxKey(bbox: MapBoundingBox): string {
    return [bbox.minLat, bbox.minLng, bbox.maxLat, bbox.maxLng].map((v) => v.toFixed(3)).join(',');
  }

  private assertCoordinates(value: Coordinates): void {
    if (
      !Number.isFinite(value.lat) ||
      !Number.isFinite(value.lng) ||
      value.lat < -90 ||
      value.lat > 90 ||
      value.lng < -180 ||
      value.lng > 180
    )
      throw new BadRequestException('Coordinates are outside the valid range.');
  }
  private setCached<T>(key: string, value: T, ttlMs: number): void {
    const now = Date.now();
    this.cache.set(key, {
      value,
      expiresAt: now + ttlMs,
      staleUntil: now + ttlMs + this.staleWindowMs,
    });
  }
  private getCached<T>(key: string): { value: T; stale: boolean } | undefined {
    const entry = this.cache.get(key) as CacheEntry<T> | undefined;
    if (!entry) return undefined;
    const now = Date.now();
    if (now > entry.staleUntil) {
      this.cache.delete(key);
      return undefined;
    }
    return { value: entry.value, stale: now > entry.expiresAt };
  }
}
