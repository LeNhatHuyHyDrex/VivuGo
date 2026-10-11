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

describe('AiToolService plan helpers', () => {
  function service() {
    return new AiToolService(new CatalogService(), { weather: jest.fn() } as never);
  }

  it('suggests grounded replacements excluding the current entity', async () => {
    const fakeItems = [
      {
        id: 'place-son-tra-001',
        name: 'Bán đảo Sơn Trà',
        type: 'PLACE',
        location: { addressLine: 'Sơn Trà', city: 'Đà Nẵng', lat: 16.1, lng: 108.2 },
        media: [],
        rating: { avg: 4.8, count: 240 },
        pricing: undefined,
        provenance: { source: { freshness: 'FRESH' } },
      },
      {
        id: 'place-hoi-an-001',
        name: 'Phố cổ Hội An',
        type: 'PLACE',
        location: { addressLine: 'Hội An', city: 'Hội An', lat: 15.9, lng: 108.3 },
        media: [],
        rating: { avg: 4.9, count: 300 },
        pricing: { currency: 'VND', priceFrom: 50000 },
        provenance: { source: { freshness: 'FRESH' } },
      },
      {
        id: 'place-hue-001',
        name: 'Đại Nội Huế',
        type: 'PLACE',
        location: { addressLine: 'Huế', city: 'Huế', lat: 16.4, lng: 107.5 },
        media: [],
        rating: { avg: 4.7, count: 200 },
        pricing: undefined,
        provenance: { source: { freshness: 'FRESH' } },
      },
    ];
    const stub = { listPersisted: async () => ({ data: fakeItems }) } as never;
    const stubbed = new AiToolService(stub, { weather: jest.fn() } as never);
    const result = await stubbed.execute<any[]>('plan.suggest_replacements', {
      entityId: 'place-son-tra-001',
      type: 'PLACE',
      city: 'Đà Nẵng',
      limit: 3,
    });
    const ids = (result.data ?? []).map((item: any) => item.entityId);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids).not.toContain('place-son-tra-001');
    for (const item of result.data ?? []) {
      expect(item.type).toBe('PLACE');
      expect(item.costSource === 'VND_CATALOG' || item.costNote === 'Chưa có giá').toBe(true);
    }
  });

  it('estimates a price honestly from VND catalog data', async () => {
    const ok = await service().execute<any>('plan.estimate_price', {
      entityId: 'place-son-tra-001',
      city: 'Đà Nẵng',
      type: 'PLACE',
    });
    expect(ok.data.entityId).toBe('place-son-tra-001');
    expect(ok.data.costSource === 'VND_CATALOG' || ok.data.costNote === 'Chưa có giá').toBe(true);
    await expect(
      service().execute('plan.estimate_price', { entityId: 'missing-id' })
    ).rejects.toThrow('Catalog entity not found');
  });

  it('reviews a budget deterministically with accuracy and buffer', async () => {
    const result = await service().execute<any>('plan.review_budget', {
      budgetMinor: 1_000_000,
      items: [
        { type: 'ACCOMMODATION', estimatedCostMinor: 500_000, costSource: 'VND_CATALOG' },
        { type: 'RESTAURANT', estimatedCostMinor: 200_000, costSource: 'UNKNOWN' },
        { type: 'PLACE', estimatedCostMinor: 100_000, costSource: 'UNKNOWN' },
      ],
    });
    expect(result.data.totalMinor).toBe(800_000);
    expect(result.data.breakdown.accommodationPct + result.data.breakdown.foodPct + result.data.breakdown.activitiesPct).toBe(100);
    expect(result.data.accuracyPct).toBe(33);
    expect(result.data.contingencyPct).toBe(15);
    expect(result.data.overBudget).toBe(false);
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
