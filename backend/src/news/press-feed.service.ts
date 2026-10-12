import { Injectable, Logger, OnModuleDestroy, Optional } from '@nestjs/common';
import { SettingsService } from '../settings/settings.module';

/**
 * External travel-press aggregator. Stores ONLY headline, short excerpt, image URL, source and
 * the original link (copyright: never full article content). In-memory cache, refreshed every 3h.
 */
export interface PressItem {
  title: string;
  excerpt: string;
  image: string | null;
  source: string;
  link: string;
  publishedAt: string;
}

export interface PressSourceStatus {
  name: string;
  ok: boolean;
  fetchedAt: string | null;
}

export const PRESS_SOURCES = [
  { name: 'VnExpress', url: 'https://vnexpress.net/rss/du-lich.rss' },
  { name: 'Tuổi Trẻ', url: 'https://tuoitre.vn/rss/du-lich.rss' },
  { name: 'Dân Trí', url: 'https://dantri.com.vn/rss/du-lich.rss' },
];

const REFRESH_MS = 3 * 60 * 60 * 1000;
const TIMEOUT_MS = 8000;
const EXCERPT_MAX = 220;

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

const unCdata = (v: string) => v.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1');

/** Strip tags then decode entities (escaped markup is stripped again after decoding). */
export function toPlainText(raw: string): string {
  let t = decodeEntities(unCdata(raw));
  t = t.replace(/<[^>]*>/g, ' ');
  t = decodeEntities(t).replace(/<[^>]*>/g, ' ');
  return t.replace(/\s+/g, ' ').trim();
}

export function truncate(text: string, max = EXCERPT_MAX): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  return `${(sp > max * 0.6 ? cut.slice(0, sp) : cut).trimEnd()}…`;
}

function tag(block: string, name: string): string | null {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1] : null;
}

const httpUrl = (v: string | undefined | null) => {
  const s = (v ?? '').trim();
  return /^https?:\/\/\S+$/i.test(s) ? s : null;
};

function extractImage(block: string, descRaw: string): string | null {
  const enc = block.match(/<enclosure\b[^>]*>/i)?.[0];
  if (enc && /type=["']?image/i.test(enc)) {
    const u = httpUrl(enc.match(/\burl=["']([^"']+)["']/i)?.[1]);
    if (u) return decodeEntities(u);
  }
  for (const m of block.matchAll(/<media:(?:content|thumbnail)\b[^>]*>/gi)) {
    const u = httpUrl(m[0].match(/\burl=["']([^"']+)["']/i)?.[1]);
    if (u) return decodeEntities(u);
  }
  const img = decodeEntities(unCdata(descRaw)).match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1];
  const u = httpUrl(img);
  return u ? decodeEntities(u) : null;
}

export function parseRss(xml: string, source: string): PressItem[] {
  const items: PressItem[] = [];
  for (const m of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const block = m[1];
    const title = toPlainText(tag(block, 'title') ?? '');
    const link = httpUrl(decodeEntities(unCdata(tag(block, 'link') ?? '')).trim());
    if (!title || !link) continue;
    const descRaw = tag(block, 'description') ?? '';
    const date = new Date(toPlainText(tag(block, 'pubDate') ?? ''));
    items.push({
      title,
      excerpt: truncate(toPlainText(descRaw)),
      image: extractImage(block, descRaw),
      source,
      link,
      publishedAt: (isNaN(date.getTime()) ? new Date(0) : date).toISOString(),
    });
  }
  return items;
}

@Injectable()
export class PressFeedService implements OnModuleDestroy {
  private readonly logger = new Logger(PressFeedService.name);
  private items: PressItem[] = [];
  private statuses: PressSourceStatus[] = PRESS_SOURCES.map((s) => ({ name: s.name, ok: false, fetchedAt: null }));
  private loadedAt = 0;
  private inflight: Promise<void> | null = null;
  private timer: NodeJS.Timeout | null = null;

  constructor(@Optional() private readonly settings?: SettingsService) {}

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async isEnabled(): Promise<boolean> {
    try {
      const s = await this.settings?.get();
      return s?.pressFeedEnabled !== false;
    } catch {
      return true;
    }
  }

  async refresh(): Promise<void> {
    if (this.inflight) return this.inflight;
    this.inflight = (async () => {
      const results = await Promise.all(PRESS_SOURCES.map((s) => this.fetchSource(s.name, s.url)));
      const previous = this.statuses;
      this.statuses = results.map((r, i) => ({
        name: PRESS_SOURCES[i].name,
        ok: r.ok,
        fetchedAt: r.ok ? new Date().toISOString() : previous[i]?.fetchedAt ?? null,
      }));
      // A failed source keeps its previously cached items so a blip does not empty the feed.
      const kept = this.items.filter((it) => results.some((r, i) => !r.ok && PRESS_SOURCES[i].name === it.source));
      const seen = new Set<string>();
      this.items = [...results.flatMap((r) => r.items), ...kept]
        .filter((it) => (seen.has(it.link) ? false : (seen.add(it.link), true)))
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
      this.loadedAt = Date.now();
      if (!this.timer) {
        this.timer = setInterval(() => void this.refresh(), REFRESH_MS);
        this.timer.unref?.();
      }
    })().finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  }

  private async fetchSource(name: string, url: string): Promise<{ ok: boolean; items: PressItem[] }> {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; VivuGoBot/1.0)', accept: 'application/rss+xml, application/xml, text/xml' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const items = parseRss(await res.text(), name);
      if (!items.length) throw new Error('no items');
      return { ok: true, items };
    } catch (e) {
      this.logger.warn(`Press source ${name} failed: ${(e as Error).message}`);
      return { ok: false, items: [] };
    }
  }

  async list(opts: { limit?: number; q?: string } = {}) {
    if (!(await this.isEnabled())) return { data: [] as PressItem[], sources: [] as PressSourceStatus[], enabled: false };
    if (!this.loadedAt) await this.refresh();
    const limit = Math.min(Math.max(Math.trunc(opts.limit ?? 20) || 20, 1), 50);
    const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();
    const q = fold((opts.q ?? '').trim());
    const data = (q ? this.items.filter((it) => fold(`${it.title} ${it.excerpt}`).includes(q)) : this.items).slice(0, limit);
    return { data, sources: this.statuses, enabled: true };
  }
}
