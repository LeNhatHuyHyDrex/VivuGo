import fs from 'node:fs';
const body = { destination: 'Đà Nẵng', startDate: '2026-11-20', endDate: '2026-11-22', travelers: 2, budgetMinor: 4000000, currency: 'VND', preferences: ['CULTURE', 'FOOD'], transport: 'MOTORBIKE' };
const t0 = Date.now();
const r = await fetch('https://api.103-241-43-26.sslip.io/v1/ai/planner/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const j = await r.json(); const ms = Date.now() - t0;
fs.writeFileSync('planner2.json', JSON.stringify({ ms, status: r.status, ...j }, null, 1));
const p = j.data; if (!p) { console.log(r.status, JSON.stringify(j).slice(0, 500)); process.exit(); }
console.log('status', r.status, 'ms', ms, 'lodging', p.lodging?.title, p.lodging?.totalMinor);
for (const d of p.days) { console.log(d.date, '|', d.theme, '|', d.rationale, '|', JSON.stringify(d.weather ?? null)); for (const it of d.items) console.log('   ', it.startTime, it.endTime, it.type, it.title, it.openStatus, it.travelMinutesFromPrevious, it.distanceMetersFromPrevious, it.source?.source, it.estimatedCostMinor, it.rationale ?? ''); }
console.log('cost', JSON.stringify(p.costBreakdown)); console.log('warnings', p.warnings);
