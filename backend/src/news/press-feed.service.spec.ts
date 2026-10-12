import { PRESS_SOURCES, PressFeedService, parseRss } from './press-feed.service';

const rss = (items: string) => `<?xml version="1.0"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel>${items}</channel></rss>`;

describe('parseRss', () => {
  it('handles CDATA, entities, html stripping and enclosure image', () => {
    const [it] = parseRss(
      rss(`<item><title><![CDATA[Đà Nẵng &amp; Hội An đón khách]]></title>
      <link>https://x.vn/a?x=1&amp;y=2</link>
      <description><![CDATA[<a href="https://x.vn/a"><img src="https://img.vn/t.jpg"></a>Chuyện <b>du lịch</b> &quot;hay&quot;. ${'dài '.repeat(100)}]]></description>
      <pubDate>Mon, 12 Oct 2026 08:00:00 +0700</pubDate>
      <enclosure url="https://img.vn/e.jpg" type="image/jpeg"/></item>`),
      'VnExpress'
    );
    expect(it.title).toBe('Đà Nẵng & Hội An đón khách');
    expect(it.link).toBe('https://x.vn/a?x=1&y=2');
    expect(it.image).toBe('https://img.vn/e.jpg');
    expect(it.excerpt.startsWith('Chuyện du lịch "hay".')).toBe(true);
    expect(it.excerpt.length).toBeLessThanOrEqual(220);
    expect(it.excerpt).not.toMatch(/[<>]/);
    expect(it.publishedAt).toBe('2026-10-12T01:00:00.000Z');
    expect(it.source).toBe('VnExpress');
  });

  it('falls back to media:content, description img, and null image', () => {
    const items = parseRss(
      rss(`<item><title>A</title><link>https://x.vn/1</link><media:content url="https://i/m.jpg" medium="image"/></item>
      <item><title>B</title><link>https://x.vn/2</link><description>&lt;img src="https://i/d.jpg"&gt;Tin B</description></item>
      <item><title>C</title><link>https://x.vn/3</link><description>no image</description></item>
      <item><title></title><link>https://x.vn/4</link></item>`),
      'S'
    );
    expect(items.map((i) => i.image)).toEqual(['https://i/m.jpg', 'https://i/d.jpg', null]);
    expect(items[1].excerpt).toBe('Tin B');
  });
});

describe('PressFeedService', () => {
  const item = (t: string, l: string, d: string) => `<item><title>${t}</title><link>${l}</link><pubDate>${d}</pubDate></item>`;
  afterEach(() => jest.restoreAllMocks());

  it('isolates failing sources, dedupes by link, sorts newest first, filters by q', async () => {
    jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
      if (String(url) === PRESS_SOURCES[0].url)
        return new Response(rss(item('Hội An đẹp', 'https://a/1', 'Mon, 12 Oct 2026 01:00:00 GMT') + item('Cũ', 'https://a/2', 'Sun, 11 Oct 2026 01:00:00 GMT')));
      if (String(url) === PRESS_SOURCES[1].url) throw new Error('timeout');
      return new Response(rss(item('Trùng', 'https://a/1', 'Mon, 12 Oct 2026 01:00:00 GMT') + item('Huế mới', 'https://b/1', 'Tue, 13 Oct 2026 01:00:00 GMT')));
    });
    const svc = new PressFeedService();
    const res = await svc.list({ limit: 10 });
    svc.onModuleDestroy();
    expect(res.data.map((d) => d.link)).toEqual(['https://b/1', 'https://a/1', 'https://a/2']);
    expect(res.sources.map((s) => s.ok)).toEqual([true, false, true]);
    expect((await svc.list({ q: 'hue' })).data.map((d) => d.title)).toEqual(['Huế mới']);
  });

  it('returns nothing when disabled in settings', async () => {
    const svc = new PressFeedService({ get: async () => ({ pressFeedEnabled: false }) } as never);
    expect((await svc.list()).enabled).toBe(false);
  });
});
