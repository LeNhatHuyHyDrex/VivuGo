import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const B = 'D:/code/Nam_4_ki1/DiDongDaNenTang/VivuGo/backend/dist/personalization/';
const { RankerService } = require(B + 'ranker.service.js');
const { contextMultiplier } = require(B + 'context.js');
const { mapGroup, cityKey } = require(B + 'group-map.js');
const { reasons } = require(B + 'reasons.js');
const { STYLE_TO_GROUP } = require(B + 'feature-builder.js');
const API = 'https://api.103-241-43-26.sslip.io/v1';
const out = {};
const get = async (p) => { const t0 = Date.now(); const r = await fetch(API + p); const j = await r.json(); return { j, ms: Date.now() - t0, status: r.status }; };
// 1. production guest recommendations, clear vs rain
for (const w of ['clear', 'rain']) {
  const { j, ms } = await get(`/recommendations?city=Da%20Nang&type=PLACE&limit=10&weather=${w}`);
  out['prod_' + w] = { ms, meta: j.meta, items: j.data.map(i => ({ name: i.name, cat: i.categories, rating: i.rating.avg, n: i.rating.count, pct: i.personalization.matchPercent, score: i.personalization.score, reasons: i.personalization.reasons })) };
}
// 2. offline profile scoring with serving code
const ranker = new RankerService();
const pool = [];
for (const t of ['PLACE', 'RESTAURANT']) { const { j } = await get(`/recommendations?city=Da%20Nang&type=${t}&limit=30&weather=clear`); pool.push(...j.data); }
const feat = (item) => ({ key: item.provenance.source.kind === 'GOOGLE_PLACES' && item.provenance.source.providerRef ? item.provenance.source.providerRef : item.slug.startsWith('gm-') ? item.slug : item.id, group: mapGroup(item.categories, item.name, item.type), type: item.type, city: cityKey(item.location.city), rating: item.rating.avg, reviews_count: item.rating.count });
const histOf = (pred, k) => pool.filter(i => pred(mapGroup(i.categories, i.name, i.type))).slice(0, k).map(i => ({ itemKey: feat(i).key, group: feat(i).group, city: feat(i).city }));
const profiles = {
  guest: { styles: [], history: [] },
  beach: { styles: ['BEACH', 'RELAX'], history: histOf(g => g === 'beach', 2) },
  culture: { styles: ['CULTURE'], history: histOf(g => g === 'culture', 2) },
  food: { styles: ['FOOD'], history: histOf(g => g === 'food' || g === 'cafe', 3) },
};
out.profiles = {};
for (const [name, p] of Object.entries(profiles)) {
  const histKeys = new Set(p.history.map(h => h.itemKey));
  const scored = pool.filter(i => !histKeys.has(feat(i).key)).map(i => {
    const f = feat(i); const ev = ranker.score(p.history, p.styles, f);
    const hasStyle = p.history.some(h => h.group === f.group) || p.styles.some(s => (STYLE_TO_GROUP[s.toLowerCase()] ?? []).includes(f.group));
    return { name: i.name, group: f.group, rating: i.rating.avg, n: i.rating.count, pct: Math.round(ev.score * 100), score: ev.score, reasons: reasons(ranker.model, ev.vector, f.group, p.history, { hasStyle, reviewsKnown: (i.rating.count ?? 0) > 0 && (i.rating.avg ?? 0) >= 4 }) };
  }).sort((a, b) => b.score - a.score);
  out.profiles[name] = { styles: p.styles, history: p.history.map(h => pool.find(i => feat(i).key === h.itemKey)?.name + ' (' + h.group + ')'), top: scored.slice(0, 5) };
}
out.pool = pool.length; out.model = ranker.model.model_version;
fs.writeFileSync('realtest.json', JSON.stringify(out, null, 1));
console.log('ok', pool.length);
