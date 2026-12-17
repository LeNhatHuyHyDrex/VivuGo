import { createRequire } from 'node:module'; import fs from 'node:fs';
const require = createRequire(import.meta.url);
const B = 'D:/code/Nam_4_ki1/DiDongDaNenTang/VivuGo/backend/dist/personalization/';
const { RankerService } = require(B + 'ranker.service.js'); const { mapGroup, cityKey } = require(B + 'group-map.js');
const API = 'https://api.103-241-43-26.sslip.io/v1'; const pool = [];
for (const t of ['PLACE', 'RESTAURANT']) { const j = await (await fetch(`${API}/recommendations?city=Da%20Nang&type=${t}&limit=30&weather=clear`)).json(); pool.push(...j.data); }
const r = new RankerService();
const feat = (i) => ({ key: i.provenance.source.kind === 'GOOGLE_PLACES' && i.provenance.source.providerRef ? i.provenance.source.providerRef : i.slug.startsWith('gm-') ? i.slug : i.id, group: mapGroup(i.categories, i.name, i.type), type: i.type, city: cityKey(i.location.city), rating: i.rating.avg, reviews_count: i.rating.count });
const groups = {}; pool.forEach(i => { const g = feat(i).group; groups[g] = (groups[g] || 0) + 1; });
const res = { pool: pool.length, groups };
const target = { beach: ['beach'], culture: ['culture'], food: ['food', 'cafe'] };
const styles = { beach: ['BEACH'], culture: ['CULTURE'], food: ['FOOD'] };
const rank = (p, s) => pool.map(i => ({ i, f: feat(i) })).map(x => ({ ...x, s: r.score(p, s, x.f).score })).sort((a, b) => b.s - a.s);
for (const k of Object.keys(target)) {
  const hist = pool.filter(i => target[k].includes(feat(i).group)).slice(0, 2).map(i => ({ itemKey: feat(i).key, group: feat(i).group, city: feat(i).city }));
  const hk = new Set(hist.map(h => h.itemKey));
  const evalRank = (p, s) => { const lst = rank(p, s).filter(x => !hk.has(x.f.key)); const pos = lst.map((x, idx) => target[k].includes(x.f.group) ? idx + 1 : null).filter(Boolean); return { top10: lst.slice(0, 10).filter(x => target[k].includes(x.f.group)).length, meanRank: +(pos.reduce((a, b) => a + b, 0) / pos.length).toFixed(1), n: pos.length, top10names: lst.slice(0,10).map(x=>x.i.name+' ['+x.f.group+'] '+Math.round(x.s*1000)/10) }; };
  res[k] = { guest: evalRank([], []), declared: evalRank([], styles[k]), declaredPlusHistory: evalRank(hist, styles[k]) };
}
fs.writeFileSync('stats.json', JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, (key, v) => key === 'top10names' ? undefined : v));
