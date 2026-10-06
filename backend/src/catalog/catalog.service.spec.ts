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

    expect(response.data).toHaveLength(1);
    expect(response.data[0]).toEqual(
      expect.objectContaining({
        type: 'ACCOMMODATION',
        bookability: 'VIVUGO_BOOKABLE',
      })
    );
    expect(response.data[0].cta).toEqual(
      expect.objectContaining({
        canBook: true,
        primaryAction: 'BOOK',
      })
    );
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
