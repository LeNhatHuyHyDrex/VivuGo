// Which catalog entries make a sensible stop. The catalog also holds ticket/tour sellers,
// play centres and bars, which must not be scheduled as sights or as lunch/dinner.

const SELLER = /^(vé|tour|thuê|dịch vụ)(\s|$)|(^|\s)(tour|massage|spa|thuê xe|booking)(\s|$)/i;
const PLAY_CENTRE = /game|karaoke|music box|khu vui chơi|kidzone|kids|bee land|timezone|jump arena/i;
const DRINKS_ONLY = /(^|\s)(bar|pub|beer|brewpub|brewing|coffee|cafe|café|cà phê|cocktail|roastery)(\s|$)|quán nhậu|lounge|beach club/i;

const nfc = (name: unknown) => String(name ?? '').normalize('NFC');
export const isSight = (name: unknown) => !SELLER.test(nfc(name).trim()) && !PLAY_CENTRE.test(nfc(name));
export const isMealPlace = (name: unknown) => !DRINKS_ONLY.test(nfc(name));

/** Rating weighted by review count, so a few 5-star votes do not outrank thousands of 4.5s. */
export const popularity = (entity: { rating?: { avg?: number | null; count?: number | null } | null }) => {
  const avg = Number(entity.rating?.avg ?? 0) || 0;
  const count = Number(entity.rating?.count ?? 0) || 0;
  return avg === 0 ? 0 : (avg * count + 4.2 * 1000) / (count + 1000);
};

const isBaNa = (name: unknown) =>
  /\bba na\b/.test(nfc(name).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase());

/**
 * Real sights only; Ba Na Hills is one outing however many listings it has.
 * keepOrder keeps the personalised ranking; without a profile, the most popular come first.
 */
export function pickSights<T extends { name?: unknown; rating?: { avg?: number | null; count?: number | null } | null }>(
  items: T[],
  keepOrder = false,
): T[] {
  let baNa = false;
  return items
    .filter((item) => isSight(item.name))
    .sort((a, b) => (keepOrder ? 0 : popularity(b) - popularity(a)))
    .filter((item) => {
      if (!isBaNa(item.name)) return true;
      if (baNa) return false;
      baNa = true;
      return true;
    });
}
