import { CatalogEntityType, CatalogItem } from '../catalog/catalog.types';

/** Ticket, tour and rental sellers are businesses, not sights. */
const SERVICE = /tour|travel|ticket|rental|(^|\s)vé(\s|$)|thuê|dịch vụ|du lịch lữ hành/i;
const GOOGLE_NOTE = /(\d(?:[.,]\d)?)\/5 từ (\d[\d.]*) đánh giá trên Google Maps/;

/**
 * How well known a venue is: its score weighted by how many people rated it, so 4.5 from
 * 20 000 visitors beats 5.0 from 3. Partner listings with no VivuGo rating yet fall back to
 * the Google figures quoted in their description.
 */
export function popularity(item: CatalogItem): number {
  let avg = item.rating.avg ?? 0;
  let count = item.rating.count ?? 0;
  if (!count) {
    const note = GOOGLE_NOTE.exec(item.description);
    if (note) {
      avg = Number(note[1].replace(',', '.'));
      count = Number(note[2].replace(/\./g, ''));
    }
  }
  return avg * Math.log10(1 + count);
}

/** Sight, stay, restaurant, sight, stay, restaurant… the most popular of each first. */
export function mixPopular(byType: Record<CatalogEntityType, CatalogItem[]>, max: number): CatalogItem[] {
  const seen = new Set<string>();
  const queues = (['PLACE', 'ACCOMMODATION', 'RESTAURANT'] as const).map((type) =>
    byType[type]
      .filter((item) => item.media.length > 0 && !(type === 'PLACE' && SERVICE.test(item.name)))
      .sort((a, b) => popularity(b) - popularity(a))
      .filter((item) => {
        const key = item.name.normalize('NFC').toLocaleLowerCase('vi').trim();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
  );
  const out: CatalogItem[] = [];
  for (let round = 0; out.length < max && queues.some((q) => round < q.length); round++) {
    for (const queue of queues) if (round < queue.length && out.length < max) out.push(queue[round]);
  }
  return out;
}
