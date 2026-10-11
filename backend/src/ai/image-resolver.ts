/**
 * Best-effort REAL photo lookup for venues whose provider gave no thumbnail.
 * Source: Wikimedia Commons (freely licensed). A match is accepted only when the
 * file title shares a distinctive word with the venue name — a wrong photo is worse
 * than a placeholder (D-023: real photos only, never generated).
 */
const cache = new Map<string, string | null>();

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();

const GENERIC = new Set([
  'restaurant', 'nha', 'hang', 'quan', 'hotel', 'resort', 'spa', 'cafe', 'coffee', 'bar', 'the', 'and',
  'da', 'nang', 'hue', 'hoi', 'an', 'vietnam', 'viet', 'nam', 'cuisine', 'seafood', 'travel', 'tour',
]);

export const distinctiveTokens = (name: string): string[] =>
  fold(name)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 4 && !GENERIC.has(token));

export async function resolveCommonsImage(name: string, city: string, timeoutMs = 3500): Promise<string | null> {
  const key = fold(`${name}|${city}`);
  if (cache.has(key)) return cache.get(key) ?? null;
  const tokens = distinctiveTokens(name);
  if (tokens.length === 0) {
    cache.set(key, null);
    return null;
  }
  try {
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      generator: 'search',
      gsrsearch: `${name} ${city}`,
      gsrnamespace: '6',
      gsrlimit: '6',
      prop: 'imageinfo',
      iiprop: 'url|mime',
      iiurlwidth: '800',
    });
    const response = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'user-agent': 'VivuGo/1.0 (itinerary photo lookup)' },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = (await response.json()) as {
      query?: { pages?: Record<string, { title?: string; imageinfo?: Array<{ thumburl?: string; mime?: string }> }> };
    };
    const pages = Object.values(body.query?.pages ?? {});
    for (const page of pages) {
      const info = page.imageinfo?.[0];
      if (!info?.thumburl || !/^image\/(jpeg|png|webp)$/.test(info.mime ?? '')) continue;
      const title = fold(page.title ?? '');
      if (tokens.some((token) => title.includes(token))) {
        cache.set(key, info.thumburl);
        return info.thumburl;
      }
    }
  } catch {
    // Offline or rate limited: leave the venue without a photo, never fail the plan.
    return null;
  }
  cache.set(key, null);
  return null;
}
