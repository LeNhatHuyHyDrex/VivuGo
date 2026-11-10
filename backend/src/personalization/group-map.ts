// Keyword order and token boundaries match ml/vivugo_ml/config.py.
const keywords: Array<[string, string[]]> = [["stay", ["hotel", "khach san", "resort", "hostel", "homestay", "guest house", "guesthouse", "lodging", "nha nghi", "villa", "apartment", "can ho", "motel", "inn", "boutique hotel"]], ["nightlife", ["bar", "pub", "night club", "nightclub", "karaoke", "beer", "quan nhau", "cocktail", "lounge", "quan bia", "nha hang bia", "disco", "club"]], ["cafe", ["cafe", "coffee", "ca phe", "tea house", "quan tra", "tra sua", "bubble tea", "bakery", "tiem banh", "dessert", "ice cream", "kem", "juice", "sinh to", "roaster"]], ["beach", ["beach", "bai bien", "bien ", "coast", "bai tam", "island", "cu lao"]], ["shopping", ["market", "cua hang", "cho noi", "shopping", "mall", "trung tam thuong mai", "supermarket", "store", "souvenir", "qua luu niem", "boutique", "tailor", "tiem may", "lantern", "den long", "ao dai", "gift", "craft"]], ["culture", ["museum", "bao tang", "temple", "chua", "pagoda", "church", "nha tho", "historical", "di tich", "heritage", "di san", "ancient", "pho co", "citadel", "hoang thanh", "lang tam", "tomb", "mausoleum", "cultural", "van hoa", "monument", "landmark", "bridge", "communal house", "dien", "palace", "gallery", "art", "theater", "theatre", "lich su", "moc lich su", "tam linh", "thanh duong", "co do", "kien truc"]], ["attraction", ["amusement", "theme park", "khu vui choi", "zoo", "aquarium", "tourist attraction", "diem tham quan", "diem du lich", "water park", "cong vien giai tri", "cable car", "cap treo", "spa", "massage", "tour", "cooking class", "workshop", "show", "entertainment", "giai tri", "cinema", "rap chieu phim", "golf", "adventure", "thu hut khach du lich", "vui choi", "san choi", "dai ly du lich", "cong vien giai tri", "playground"]], ["nature", ["park", "cong vien", "mountain", "nui", "waterfall", "thac", "forest", "rung", "nature", "garden", "vuon", "lake", "river", "hiking", "trail", "cave", "national park", "vuon quoc gia", "peninsula", "ban dao", "scenic", "thang canh", "view", "ngam canh", "viewpoint", "hot spring", "suoi", "natural"]], ["food", ["restaurant", "nha hang", "quan an", "food", "eatery", "diner", "noodle", "pho", "bun ", "banh", "com ", "seafood", "hai san", "bbq", "nuong", "vietnamese", "street food", "an vat", "buffet", "hot pot", "lau ", "grill", "pizza", "steak", "sushi", "mi quang", "cao lau", "snack", "takeaway", "kitchen", "bistro", "canteen"]]];
const exact: Record<string, string> = { cho: 'shopping', hang: 'nature', ho: 'nature', song: 'nature', dao: 'beach', dinh: 'culture', nui: 'nature', cau: 'culture', bien: 'beach' };
const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0111/gi, 'd').toLowerCase();
function match(text: string, allowed?: string[]): string | undefined {
  for (const [group, words] of keywords) {
    if (allowed && !allowed.includes(group)) continue;
    for (const word of words) {
      const escaped = word.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`).test(text)) return group;
    }
  }
}
export function mapGroup(categories: string[] = [], name = '', type?: string): string {
  for (const category of categories) {
    if (typeof category !== 'string') continue;
    const normalized = normalize(category).trim();
    const group = ['beach', 'food', 'cafe', 'culture', 'nature', 'nightlife', 'shopping', 'stay', 'attraction', 'other'].includes(normalized) ? normalized : exact[normalized] || match(normalized);
    if (group) return group;
  }
  const byName = match(normalize(name), ['stay', 'nightlife', 'cafe', 'food', 'beach']);
  return byName || (type === 'ACCOMMODATION' ? 'stay' : type === 'RESTAURANT' ? 'food' : 'other');
}
export function cityKey(city?: string | null): string | null {
  if (!city) return null;
  const c = normalize(city);
  if (c.includes('hoi an') || c.includes('quang nam')) return 'Hoi An';
  if (c.includes('da nang')) return 'Da Nang';
  if (c.includes('hue') || c.includes('thua thien')) return 'Hue';
  return c.trim();
}

