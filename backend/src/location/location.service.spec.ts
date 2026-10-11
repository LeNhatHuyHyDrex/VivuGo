import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CatalogService } from '../catalog/catalog.service';
import { LocationService } from './location.service';

function configWith(values: Record<string, string>): ConfigService {
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

describe('LocationService', () => {
  const catalog = () => new CatalogService();

  it('reports no provider basemap by default but still returns real catalog markers', async () => {
    const service = new LocationService(catalog());
    const response = await service.markers({
      center: { lat: 16.0544, lng: 108.2022 },
      radiusKm: 50,
    });
    expect(response.provider).toBe('NONE');
    expect(response.providerConfigured).toBe(false);
    expect(response.data.length).toBe(3);
    expect(response.cache.hit).toBe(false);
    expect(response.data[0]).toMatchObject({
      id: expect.any(String),
      slug: expect.any(String),
      type: expect.any(String),
      position: { lat: expect.any(Number), lng: expect.any(Number) },
    });
  });

  it('reports the configured provider honestly', async () => {
    const service = new LocationService(catalog(), configWith({ MAP_PROVIDER: 'GOOGLE_MAPS' }));
    const response = await service.markers({
      center: { lat: 16.0544, lng: 108.2022 },
      radiusKm: 50,
    });
    expect(response.provider).toBe('GOOGLE_MAPS');
    expect(response.providerConfigured).toBe(true);
  });

  it('falls back to NONE for an unknown provider value', async () => {
    const service = new LocationService(catalog(), configWith({ MAP_PROVIDER: 'MAPBOX' }));
    const response = await service.markers({ center: { lat: 16.0544, lng: 108.2022 } });
    expect(response.provider).toBe('NONE');
    expect(response.providerConfigured).toBe(false);
  });

  it('filters markers by type and bookable state', async () => {
    const service = new LocationService(catalog());
    const places = await service.markers({
      center: { lat: 16.0544, lng: 108.2022 },
      radiusKm: 50,
      type: 'PLACE',
    });
    expect(places.data).toHaveLength(1);
    expect(places.data[0].type).toBe('PLACE');

    const bookable = await service.markers({
      center: { lat: 16.0544, lng: 108.2022 },
      radiusKm: 50,
      bookableOnly: true,
    });
    // The son-tra-retreat demo is discovery-only, so no in-memory marker is bookable.
    expect(bookable.data).toHaveLength(0);
    expect(bookable.data.every((marker) => marker.bookable)).toBe(true);
    expect(bookable.appliedFilters.bookableOnly).toBe(true);
  });

  it('filters markers by bounding box and echoes the applied bounds', async () => {
    const service = new LocationService(catalog());
    const response = await service.markers({
      center: { lat: 16.0544, lng: 108.2022 },
      bbox: { minLat: 16.05, minLng: 108.23, maxLat: 16.09, maxLng: 108.26 },
    });
    expect(response.bounds).toEqual({
      minLat: 16.05,
      minLng: 108.23,
      maxLat: 16.09,
      maxLng: 108.26,
    });
    expect(response.appliedFilters.bbox).toBeDefined();
    expect(response.appliedFilters.radiusKm).toBeUndefined();
    expect(response.data.map((marker) => marker.slug)).toEqual(['nha-hang-bien-xanh']);
  });

  it('caches markers and reports a cache hit on repeat calls', async () => {
    const service = new LocationService(catalog());
    const query = { center: { lat: 16.0544, lng: 108.2022 }, radiusKm: 50 };
    const first = await service.markers(query);
    const second = await service.markers(query);
    expect(first.cache.hit).toBe(false);
    expect(second.cache.hit).toBe(true);
    expect(second.cache.stale).toBe(false);
    expect(second.data).toEqual(first.data);
  });

  it('rejects invalid coordinates and bounds', async () => {
    const service = new LocationService(catalog());
    await expect(service.markers({ center: { lat: 190, lng: 108 } })).rejects.toBeInstanceOf(
      BadRequestException
    );
    await expect(
      service.markers({
        center: { lat: 16, lng: 108 },
        bbox: { minLat: 17, minLng: 108, maxLat: 16, maxLng: 109 },
      })
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.markers({
        center: { lat: 16, lng: 108 },
        bbox: { minLat: 16, minLng: 108, maxLat: Number.NaN, maxLng: 109 },
      })
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
