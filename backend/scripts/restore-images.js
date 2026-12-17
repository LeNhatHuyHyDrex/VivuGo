// Replace expired Google photo links with copies on Cloudinary, most visible places first.
// Costs one SerpApi search per place (free plan: 250/month, 50/hour). Safe to re-run:
// rows already moved to Cloudinary are skipped.
// Run on the server: cd /opt/vivugo/backend && node --env-file=.env scripts/restore-images.js 50
// Each OK line holds the old link, so keep the output if you may want to undo.
const { PrismaClient } = require('@prisma/client');
const { createHash } = require('node:crypto');

const LIMIT = Number(process.argv[2] || 0);
const API = `http://localhost:${process.env.PORT || 3100}/v1`;
const timeout = () => AbortSignal.timeout(30_000);

async function listed(path) {
  const body = await (await fetch(`${API}/${path}`, { signal: timeout() })).json();
  return Array.isArray(body.data) ? body.data : body.data?.items || [];
}

async function upload(bytes, type, publicId) {
  const params = { folder: 'vivugo/places', public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  const signature = createHash('sha1')
    .update(Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&') + process.env.CLOUDINARY_API_SECRET)
    .digest('hex');
  const form = new FormData();
  form.set('file', new Blob([bytes], { type }), 'photo');
  for (const [k, v] of Object.entries({ ...params, api_key: process.env.CLOUDINARY_API_KEY, signature })) form.set(k, String(v));
  const url = `https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload`;
  const body = await (await fetch(url, { method: 'POST', body: form, signal: timeout() })).json();
  if (!body.secure_url) throw new Error('cloudinary upload refused');
  return body.secure_url;
}

async function download(link) {
  for (const url of [link.replace(/=w\d+-h\d+[^=/]*$/, '=w800-h600'), link]) {
    const response = await fetch(url, { signal: timeout() });
    const type = response.headers.get('content-type') || '';
    if (response.ok && type.startsWith('image/')) return { bytes: Buffer.from(await response.arrayBuffer()), type };
  }
  return null;
}

(async () => {
  const db = new PrismaClient();
  // The order visitors meet them: home suggestions, the Explore default list, then each tab.
  const paths = [
    ...['Da+Nang', 'Hoi+An', 'Hue'].map((city) => `recommendations?city=${city}&limit=8`),
    // The web Explore page asks for Da Nang first.
    'recommendations?city=Da+Nang&limit=12',
    'catalog/items?limit=50&type=PLACE&city=Da+Nang',
    'catalog/items?limit=50',
    'catalog/items?type=PLACE&limit=50',
    'catalog/items?type=RESTAURANT&limit=50',
    'catalog/items?type=PLACE&limit=50&offset=50',
    'catalog/items?type=RESTAURANT&limit=50&offset=50',
  ];
  const ids = new Set();
  for (const path of paths) for (const item of await listed(path)) ids.add(item.id);

  const select = { id: true, name: true, externalId: true, sourceImageUrl: true };
  const where = { sourceImageUrl: { contains: 'googleusercontent' }, externalId: { not: null } };
  const rows = new Map();
  for (const table of ['place', 'restaurant']) {
    for (const row of await db[table].findMany({ where, select })) rows.set(row.id, { ...row, table });
  }
  const ordered = [...ids, ...[...rows.keys()].filter((id) => !ids.has(id))];
  const todo = ordered.map((id) => rows.get(id)).filter(Boolean).slice(0, LIMIT);
  console.log(`waiting for a new picture: ${rows.size}; this run: ${todo.length}`);

  let done = 0;
  // The second key is spent first; the main one keeps a reserve for the app itself.
  const keys = [
    { value: process.env.SERPAPI_API_KEY_2, reserve: 0 },
    { value: process.env.SERPAPI_API_KEY, reserve: 40 },
  ].filter((key) => key.value);
  for (const row of todo) {
    try {
      let body = null;
      while (!body && keys.length) {
        const key = keys[0];
        const account = await (await fetch(`https://serpapi.com/account.json?api_key=${key.value}`, { signal: timeout() })).json();
        if (!(account.total_searches_left > key.reserve)) {
          keys.shift();
          continue;
        }
        const query = new URLSearchParams({ engine: 'google_maps', type: 'place', place_id: row.externalId, hl: 'vi', api_key: key.value });
        const answer = await (await fetch(`https://serpapi.com/search.json?${query}`, { signal: timeout() })).json();
        if (/run out|limit|throughput|too many/i.test(answer.error || '')) keys.shift();
        else body = answer;
      }
      if (!body) {
        console.log('STOP: no SerpApi searches left to spend');
        break;
      }
      const place = body.place_results || {};
      const link = place.thumbnail || place.images?.[0]?.thumbnail;
      const photo = link && (await download(link));
      if (!photo) {
        console.log(`NONE ${row.name}`);
        continue;
      }
      const url = await upload(photo.bytes, photo.type, row.id);
      await db[row.table].update({ where: { id: row.id }, data: { sourceImageUrl: url } });
      done += 1;
      console.log(`OK ${JSON.stringify({ table: row.table, id: row.id, name: row.name, old: row.sourceImageUrl, new: url })}`);
    } catch (error) {
      // Error names only: request URLs carry the API key.
      console.log(`FAIL ${row.name}: ${error.constructor.name}`);
    }
  }
  console.log(`restored ${done}/${todo.length}; still waiting: ${rows.size - done}`);
  await db.$disconnect();
})().catch((error) => {
  console.log('failed:', error.constructor.name);
  process.exit(1);
});
