import { CatalogService } from './catalog.service';

describe('CatalogService', () => {
  const service = new CatalogService();

  it('returns deterministic ranking with catalog trust metadata', () => {
    const response = service.list({ city: 'Đà Nẵng' });

    expect(response.data).toHaveLength(3);
    expect(response.data[0].ranking.score).toBeGreaterThanOrEqual(response.data[1].ranking.score);
    expect(response.data[0].provenance.ownership).toBe('EXTERNAL_DISCOVERY');
    expect(response.data[0].cta.canBook).toBe(false);
  });

  it('filters only truly bookable accommodation inventory', () => {
    const response = service.list({ bookableOnly: true });

    // The son-tra-retreat demo is discovery-only, so no in-memory item qualifies.
    expect(response.data).toHaveLength(0);
  });

  it('never enables booking for stale or unavailable data', () => {
    const stale = service.getBySlug('nha-hang-bien-xanh');

    expect(stale?.provenance.source.freshness).toBe('STALE');
    expect(stale?.cta.canBook).toBe(false);
    expect(stale?.cta.primaryAction).toBe('UNAVAILABLE');
  });

  it('normalizes natural-language search terms and filters accommodation types', () => {
    expect(service.list({ q: 'khach san' }).data).toEqual(
      expect.arrayContaining([expect.objectContaining({ type: 'ACCOMMODATION' })])
    );
    expect(service.list({ accommodationType: 'HOMESTAY' }).data).toEqual([]);
    expect(service.list({ q: 'cong vien' }).data).toEqual(
      expect.arrayContaining([expect.objectContaining({ type: 'PLACE' })])
    );
  });

  it('paginates ranked results with offset and exposes total/hasMore', () => {
    const all = service.list({});
    const total = all.data.length;
    expect(total).toBeGreaterThan(1);
    const page1 = service.list({ limit: 1, offset: 0 });
    const page2 = service.list({ limit: 1, offset: 1 });
    expect(page1.data[0].id).toBe(all.data[0].id);
    expect(page2.data[0].id).toBe(all.data[1].id);
    expect(page1.meta).toEqual(expect.objectContaining({ total, limit: 1, offset: 0, hasMore: true }));
    const last = service.list({ limit: 5, offset: total - 1 });
    expect(last.meta).toEqual(expect.objectContaining({ count: 1, hasMore: false, offset: total - 1 }));
    expect(service.list({ offset: 999 }).data).toEqual([]);
  });

  it('returns undefined for unknown slug', () => {
    expect(service.getBySlug('does-not-exist')).toBeUndefined();
  });

  it('maps a SerpApi discovery result without making it bookable', async () => {
    const previousKey = process.env.SERPAPI_API_KEY;
    process.env.SERPAPI_API_KEY = 'test-key';
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        local_results: [
          {
            place_id: 'place-1',
            title: 'Sunrise Homestay Da Nang',
            type: 'Guest house',
            address: 'Đà Nẵng, Vietnam',
            gps_coordinates: { latitude: 16.06, longitude: 108.24 },
            rating: 4.8,
            reviews: 120,
            thumbnail: 'https://example.com/photo.jpg',
          },
        ],
      }),
    } as Response);

    try {
      const response = await new CatalogService().listPersisted({ q: 'homestay Da Nang' });
      expect(response.data[0]).toEqual(
        expect.objectContaining({
          type: 'ACCOMMODATION',
          accommodationType: 'HOMESTAY',
          bookability: 'DISCOVERY_ONLY',
          media: [expect.objectContaining({ url: 'https://example.com/photo.jpg' })],
        })
      );
      expect(response.data[0].cta.canBook).toBe(false);
      expect(response.data[0].description).toContain('4.8/5 từ 120 lượt đánh giá trên Google');
      expect(response.data[0].description).not.toContain('SerpApi');
    } finally {
      fetchMock.mockRestore();
      if (previousKey === undefined) delete process.env.SERPAPI_API_KEY;
      else process.env.SERPAPI_API_KEY = previousKey;
    }
  });

  it('keeps the son-tra-retreat demo discovery-only with no fake booking evidence', () => {
    const demo = service.getBySlug('son-tra-retreat');

    expect(demo).toEqual(
      expect.objectContaining({
        bookability: 'DISCOVERY_ONLY',
        amenities: [],
        policies: [],
      }),
    );
    expect(demo?.cta).toEqual(
      expect.objectContaining({
        canViewDetails: true,
        canBook: false,
        primaryAction: 'VIEW_DETAILS',
        reason: 'DISCOVERY_ONLY',
      }),
    );
    expect(demo?.trust.isPartner).toBe(false);
    expect(demo?.provenance.ownership).toBe('EXTERNAL_DISCOVERY');
  });

  it('matches city against the address line, not just the city field', () => {
    const response = service.list({ city: 'Sơn Trà' });

    expect(response.data.map((item) => item.slug)).toContain('ban-dao-son-tra');
  });

  it('maps display labels to stored city keys', async () => {
    const prismaMock = {
      place: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'place-hue-1',
            slug: 'dai-noi-hue',
            name: 'Đại Nội Huế',
            description: '',
            lat: 16.46,
            lng: 107.58,
            addressLine: 'Đại Nội',
            city: 'Hue',
            source: 'MANUAL_IMPORT',
            externalId: 'demo-place-dai-noi',
            sourceFetchedAt: new Date(),
            freshness: 'FRESH',
            ratingAvg: null,
            ratingCount: null,
            status: 'ACTIVE',
            deletedAt: null,
          },
        ]),
      },
      restaurant: { findMany: jest.fn().mockResolvedValue([]) },
      accommodation: { findMany: jest.fn().mockResolvedValue([]) },
      mediaAsset: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const persisted = new CatalogService(prismaMock as never);

    const response = await persisted.listPersisted({ city: 'Thừa Thiên Huế' });

    expect(response.data.map((item) => item.slug)).toContain('dai-noi-hue');
  });

  it('discovers providers on a city-only search', async () => {
    const previousKey = process.env.SERPAPI_API_KEY;
    process.env.SERPAPI_API_KEY = 'test-key';
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        local_results: [
          {
            place_id: 'lien-chieu-hotel-1',
            title: 'Lien Chieu Riverside Hotel',
            type: 'Hotel',
            address: 'Đường Nguyễn Lương Bằng, Liên Chiểu, Đà Nẵng',
            gps_coordinates: { latitude: 16.07, longitude: 108.15 },
            thumbnail: 'https://example.com/lien-chieu.jpg',
          },
        ],
      }),
    } as Response);

    try {
      const response = await new CatalogService().listPersisted({ city: 'Đà Nẵng', type: 'ACCOMMODATION' });
      expect(response.data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            bookability: 'DISCOVERY_ONLY',
            provenance: expect.objectContaining({
              ownership: 'EXTERNAL_DISCOVERY',
            }),
          }),
        ]),
      );
    } finally {
      fetchMock.mockRestore();
      if (previousKey === undefined) delete process.env.SERPAPI_API_KEY;
      else process.env.SERPAPI_API_KEY = previousKey;
    }
  });

  it('does not spend a paid search when our own data already answers', async () => {
    const previousKey = process.env.SERPAPI_API_KEY;
    process.env.SERPAPI_API_KEY = 'test-key';
    const fetchMock = jest.spyOn(global, 'fetch');
    const place = (n: number) => ({
      id: `place-${n}`, slug: `bien-${n}`, name: `Biển ${n}`, description: '', lat: 16, lng: 108,
      addressLine: `Đường ${n}`, city: 'Da Nang', source: 'MANUAL_IMPORT', externalId: `p${n}`,
      sourceFetchedAt: new Date(), freshness: 'FRESH', ratingAvg: null, ratingCount: null,
      status: 'ACTIVE', deletedAt: null,
    });
    const prismaMock = {
      place: { findMany: jest.fn().mockResolvedValue([place(1), place(2), place(3)]) },
      restaurant: { findMany: jest.fn().mockResolvedValue([]) },
      accommodation: { findMany: jest.fn().mockResolvedValue([]) },
      mediaAsset: { findMany: jest.fn().mockResolvedValue([]) },
    };

    try {
      const response = await new CatalogService(prismaMock as never).listPersisted({ city: 'Đà Nẵng' });
      expect(response.data).toHaveLength(3);
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      fetchMock.mockRestore();
      if (previousKey === undefined) delete process.env.SERPAPI_API_KEY;
      else process.env.SERPAPI_API_KEY = previousKey;
    }
  });

  it('pauses paid search after the provider refuses (quota used up)', async () => {
    const previousKey = process.env.SERPAPI_API_KEY;
    process.env.SERPAPI_API_KEY = 'test-key';
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 429 } as Response);

    try {
      const catalog = new CatalogService();
      await catalog.listPersisted({ q: 'zzz khong co 1' });
      await catalog.listPersisted({ q: 'zzz khong co 2' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      fetchMock.mockRestore();
      if (previousKey === undefined) delete process.env.SERPAPI_API_KEY;
      else process.env.SERPAPI_API_KEY = previousKey;
    }
  });

  it('maps explicit SerpApi prices to reference pricing without converting', async () => {
    const previousKey = process.env.SERPAPI_API_KEY;
    process.env.SERPAPI_API_KEY = 'test-key';
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        local_results: [
          {
            place_id: 'priced-hotel-1',
            title: 'Priced Hotel Da Nang',
            type: 'Hotel',
            address: 'Da Nang, Vietnam',
            price: '$184',
            thumbnail: 'https://example.com/priced.jpg',
          },
          {
            place_id: 'ranged-hotel-1',
            title: 'Ranged Hotel Da Nang',
            type: 'Hotel',
            address: 'Da Nang, Vietnam',
            price: '$100–$200',
          },
        ],
      }),
    } as Response);

    try {
      const response = await new CatalogService().listPersisted({ city: 'Đà Nẵng', type: 'ACCOMMODATION' });
      const priced = response.data.find((item) => item.slug.includes('priced-hotel-1'));
      expect(priced?.pricing).toEqual({ currency: 'USD', priceFrom: 184 });
      const ranged = response.data.find((item) => item.slug.includes('ranged-hotel-1'));
      expect(ranged?.pricing).toBeUndefined();
    } finally {
      fetchMock.mockRestore();
      if (previousKey === undefined) delete process.env.SERPAPI_API_KEY;
      else process.env.SERPAPI_API_KEY = previousKey;
    }
  });

  it('calculates safe CTA from all truth signals', () => {
    expect(CatalogService.ctaFor('VIVUGO_BOOKABLE', 'FRESH', 'VERIFIED')).toEqual({
      canViewDetails: true,
      canBook: true,
      primaryAction: 'BOOK',
    });
    expect(CatalogService.ctaFor('VIVUGO_BOOKABLE', 'STALE', 'VERIFIED')).toEqual(
      expect.objectContaining({
        canBook: false,
        primaryAction: 'UNAVAILABLE',
        reason: 'STALE',
      })
    );
  });
});
