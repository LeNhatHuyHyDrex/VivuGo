export const GROUPS = ['beach', 'food', 'cafe', 'culture', 'nature', 'nightlife', 'shopping', 'stay', 'attraction', 'other'] as const;
export const STYLE_TO_GROUP: Record<string, readonly string[]> = {
  beach: ['beach'], food: ['food', 'cafe'], culture: ['culture'], nature: ['nature'],
  adventure: ['nature', 'attraction'], relax: ['beach', 'cafe', 'nature'],
  nightlife: ['nightlife'], shopping: ['shopping'],
};
export const FEATURE_ORDER = [
  ...GROUPS.map(g => `u_style_${g}`), 'u_hist_n', ...GROUPS.map(g => `i_group_${g}`),
  ...['PLACE', 'RESTAURANT', 'ACCOMMODATION'].map(t => `i_type_${t}`),
  'i_rating_bayes', 'i_log_reviews', 'x_style_match', 'x_cooc', 'x_same_city_as_hist',
];
export interface HistoryItem { itemKey?: string; group?: string; city?: string | null }
export interface FeatureItem { key?: string; group?: string; type?: string; city?: string | null; rating?: number | null; reviews_count?: number | null }
export type Neighbours = Record<string, [string, number][]>;
export interface Scaler { mean: number[]; scale: number[] }
const canonical = (key?: string) => key?.startsWith('gm-') ? key.slice(3) : key;
const validGroup = (group?: string) => GROUPS.includes(group as typeof GROUPS[number]) ? group! : 'other';
export function userStyle(history: HistoryItem[], declaredStyles: string[]): number[] {
  const counts: number[] = GROUPS.map(() => 1);
  history.forEach(h => counts[GROUPS.indexOf(validGroup(h.group) as typeof GROUPS[number])]++);
  const hist = counts.map(c => c / (history.length + GROUPS.length));
  const styles = [...new Set(declaredStyles.map(s => String(s).toLowerCase()))].filter(s => STYLE_TO_GROUP[s]).sort();
  if (!styles.length) return hist;
  const declared: number[] = GROUPS.map(() => 0);
  styles.forEach(s => STYLE_TO_GROUP[s].forEach(g => {
    declared[GROUPS.indexOf(g as typeof GROUPS[number])] += 1 / (styles.length * STYLE_TO_GROUP[s].length);
  }));
  return hist.map((h, i) => (history.length * h + 3 * declared[i]) / (history.length + 3));
}
export function computeFeatures(history: HistoryItem[], declaredStyles: string[], item: FeatureItem, neighbours: Neighbours, priorC: number, priorM = 20): number[] {
  // u_* use history only: training never saw a declared style, so feeding one in pushed every score near 100%.
  const style = userStyle(history, []);
  // Declared styles act through x_style_match only, which is what tells matching places apart.
  const taste = userStyle(history, declaredStyles);
  const group = validGroup(item.group);
  const kind = item.type || ({food: 'RESTAURANT', cafe: 'RESTAURANT', nightlife: 'RESTAURANT', stay: 'ACCOMMODATION'} as Record<string, string>)[group] || 'PLACE';
  const count = Math.max(0, Number(item.reviews_count || 0));
  const rating = Number(item.rating || priorC);
  const bayes = (rating * count + priorM * priorC) / (count + priorM);
  const key = canonical(item.key);
  const links = new Map((neighbours[key || ''] || neighbours[item.key || ''] || []).map(([k, v]) => [canonical(k), v]));
  const other = history.filter(h => canonical(h.itemKey) !== key);
  const cooc = other.length ? other.reduce((sum, h) => sum + (links.get(canonical(h.itemKey)) || 0), 0) / other.length : 0;
  const sameCity = history.length ? history.filter(h => !!item.city && h.city === item.city).length / history.length : 0;
  const norm = Math.sqrt(taste.reduce((sum, x) => sum + x * x, 0));
  return [...style, Math.log1p(history.length), ...GROUPS.map(g => Number(group === g)),
    ...['PLACE', 'RESTAURANT', 'ACCOMMODATION'].map(t => Number(kind === t)),
    bayes, Math.log1p(count), taste[GROUPS.indexOf(group as typeof GROUPS[number])] / norm, cooc, sameCity];
}
export function standardize(vector: number[], scaler: Scaler): number[] {
  return vector.map((x, i) => (x - scaler.mean[i]) / scaler.scale[i]);
}
export function probability(vector: number[], scaler: Scaler, coef: number[], intercept: number): number {
  const z = standardize(vector, scaler).reduce((sum, x, i) => sum + x * coef[i], intercept);
  return 1 / (1 + Math.exp(-Math.max(-700, Math.min(700, z))));
}
