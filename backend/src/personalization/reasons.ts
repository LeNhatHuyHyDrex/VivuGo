import { HistoryItem, standardize } from './feature-builder';
import { RankerModel } from './ranker.service';
const labels: Record<string, string> = { beach: 'biển', food: 'ẩm thực', cafe: 'cà phê', culture: 'văn hóa', nature: 'thiên nhiên', nightlife: 'đời sống đêm', shopping: 'mua sắm', stay: 'lưu trú', attraction: 'vui chơi', other: 'địa điểm' };
export function reasons(model: RankerModel, vector: number[], group: string, history: HistoryItem[], facts: { rainIndoor?: boolean; isOpen?: boolean | null; hasStyle?: boolean; reviewsKnown?: boolean }): string[] {
  const contributions = standardize(vector, model.scaler).map((x, i) => ({ name: model.feature_order[i], value: x * model.coef[i] }));
  const list: Array<{ text: string; value: number }> = [];
  for (const { name, value } of contributions) {
    if (value <= 0) continue;
    let text: string | undefined;
    if (name === 'x_style_match' && facts.hasStyle) text = `Hợp sở thích ${labels[group] || labels.other}`;
    else if (name === 'x_cooc' && vector[model.feature_order.indexOf(name)] > 0) text = 'Người có gu giống bạn cũng thích';
    else if ((name === 'i_log_reviews' || name === 'i_rating_bayes') && facts.reviewsKnown) text = 'Được nhiều người đánh giá cao';
    else if (name === `i_group_${group}` && history.some(h => h.group === group)) text = `Đúng kiểu ${labels[group] || labels.other} bạn hay chọn`;
    if (text) list.push({ text, value });
  }
  list.sort((a, b) => b.value - a.value);
  const result = [...new Set(list.map(x => x.text))];
  if (facts.rainIndoor) result.push('Trong nhà – hợp trời mưa');
  if (facts.isOpen === true) result.push('Đang mở cửa');
  return [...new Set(result)].slice(0, 3);
}
