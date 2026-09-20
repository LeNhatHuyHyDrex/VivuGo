import { LocationService } from './location.service';
import { WeatherApiClient } from './weatherapi.client';
import { CatalogService } from '../catalog/catalog.service';

describe('LocationService', () => {
  let service: LocationService;

  beforeEach(() => {
    service = new LocationService(new CatalogService(), { enabled: false } as WeatherApiClient);
  });

  it('returns compliant provider metadata and catalog markers', () => {
    const response = service.markers({ lat: 16.0544, lng: 108.2022 });
    expect(response.provider).toBe('TENCENT_MAPS_PROXY');
    expect(response.data.length).toBeGreaterThan(0);
    expect(response.cache.hit).toBe(false);
  });

  it('uses in-memory cache for repeated weather requests', async () => {
    const first = await service.weather({ lat: 16.0544, lng: 108.2022 }, '2026-09-18');
    const second = await service.weather({ lat: 16.0544, lng: 108.2022 }, '2026-09-18');
    expect(first.cache.hit).toBe(false);
    expect(second.cache.hit).toBe(true);
    expect(second.timezone).toBe('Asia/Ho_Chi_Minh');
  });

  it('rejects invalid coordinates and dates', async () => {
    expect(() => service.markers({ lat: 190, lng: 108 })).toThrow('Coordinates');
    await expect(service.weather({ lat: 16, lng: 108 }, '18-09-2026')).rejects.toThrow('YYYY-MM-DD');
  });
});
