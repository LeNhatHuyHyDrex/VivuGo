import { CatalogService } from '../catalog/catalog.service';
import { AiToolService } from './ai-tool.service';

describe('AiToolService catalog persistence', () => {
  it('searches the persisted catalog asynchronously', async () => {
    const catalog = new CatalogService();
    const persisted = jest.spyOn(catalog, 'listPersisted');
    const service = new AiToolService(catalog, { weather: jest.fn() } as never);

    const result = await service.execute('catalog.search', { city: 'Đà Nẵng' });

    expect(persisted).toHaveBeenCalledWith({ city: 'Đà Nẵng', limit: 20 });
    expect(result.data).toHaveLength(3);
  });
});

describe('AiToolService weather integration', () => {
  it('uses WeatherService and returns normalized provenance', async () => {
    const weather = {
      weather: jest.fn().mockResolvedValue({
        location: { lat: 16.0544, lng: 108.2022 },
        date: '2026-09-20',
        condition: 'rain',
        temperatureC: 28,
        precipitationProbability: 80,
        providerUsed: 'OPEN_METEO',
        freshness: 'FRESH',
        fetchedAt: '2026-09-20T00:00:00.000Z',
      }),
    };
    const service = new AiToolService(new CatalogService(), weather as never);
    const result = await service.execute('weather.get', {
      lat: 16.0544,
      lng: 108.2022,
      date: '2026-09-20',
    });

    expect(weather.weather).toHaveBeenCalledWith({ lat: 16.0544, lng: 108.2022 }, '2026-09-20');
    expect(result.provenance.source).toBe('OPEN_METEO');
  });
});
