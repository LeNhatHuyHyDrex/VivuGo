// The catalog stores ticket, tour and rental businesses as places. These helpers keep
// them out of sightseeing lists and rank real destinations by their Google reviews.

export const isService = (name: string) =>
  /^(vé|tour|thuê|dịch vụ)(\s|$)|(^|\s)(tour|massage|spa|thuê xe|booking)(\s|$)/i.test(name.normalize("NFC").trim());

// Indoor play centres are fine in lists, but not as headline sights.
const isVenue = (name: string) => /game|karaoke|music box|khu vui chơi|kidzone|kids|bee land|timezone/i.test(name.normalize("NFC"));

// Weighted rating: a handful of 5-star reviews must not outrank thousands of 4.5s.
export const popularity = (rating: number | null, count: number | null) =>
  rating === null ? 0 : (rating * (count ?? 0) + 4.2 * 1000) / ((count ?? 0) + 1000);

// Highlight rows show landmarks only: Google tags shops and offices as attractions too.
const isLandmark = (name: string) =>
  /(^|\s)(bãi|biển|chùa|đại nội|hoàng thành|lăng|cầu|phố cổ|đảo|bảo tàng|đỉnh|núi|ngũ hành sơn|bà nà|ba na|sơn trà|son tra|thánh địa|mỹ sơn|rừng dừa|đèo|suối|công viên|nhà thờ|tượng đài|beach|pagoda|temple|tomb|bridge)(\s|$)/i.test(name.normalize("NFC"));

const sightKey = (name: string) => {
  const plain = name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/đ/g, "d").trim();
  // Google lists many spots inside Ba Na Hills; one card is enough in a highlight row.
  return /\bba na\b/.test(plain) ? "ba na" : plain;
};

export function topSights<T extends { name: string; imageUrl: string; rating: number | null; reviewCount: number | null }>(
  items: T[],
  limit: number,
): T[] {
  const seen = new Set<string>();
  return items
    .filter((item) => item.imageUrl && !isService(item.name) && !isVenue(item.name) && isLandmark(item.name))
    .sort((a, b) => popularity(b.rating, b.reviewCount) - popularity(a.rating, a.reviewCount))
    .filter((item) => {
      const key = sightKey(item.name);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit);
}
