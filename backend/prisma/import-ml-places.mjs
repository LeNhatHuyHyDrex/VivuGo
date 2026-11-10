#!/usr/bin/env node
// Idempotent import of Google Maps (SerpApi) places collected by the ML pipeline into the catalog.
// Matches on (source=GOOGLE_PLACES, external_id=Google place_id). Lodging is never imported
// (accommodations are bookable listings). Run: npm run ml:import  (env from .env.local).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

const here = dirname(fileURLToPath(import.meta.url));
const file = process.env.ML_ITEMS_JSON ?? resolve(here, '../../ml/data/processed/items.json');
const items = JSON.parse(readFileSync(file, 'utf8'));
const prisma = new PrismaClient();
const fetchedAt = new Date();

const DAYS = { 'thứ hai': 'mon', 'thứ ba': 'tue', 'thứ tư': 'wed', 'thứ năm': 'thu', 'thứ sáu': 'fri', 'thứ bảy': 'sat', 'chủ nhật': 'sun' };
const RESTAURANT_GROUPS = new Set(['food', 'cafe', 'nightlife']);

const normalize = (s) =>
  (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();
const slugOf = (placeId) => `gm-${placeId.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;

function hoursOf(raw) {
  if (!raw) return null;
  const h = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const weekly = {};
  for (const [k, v] of Object.entries(h.weekly ?? {})) {
    const d = DAYS[k.toLowerCase()];
    if (d && typeof v === 'string' && v.trim()) weekly[d] = v.trim();
  }
  const out = { ...(h.summary ? { summary: h.summary } : {}), ...(Object.keys(weekly).length ? { weekly } : {}) };
  return Object.keys(out).length ? out : null;
}

function common(it) {
  return {
    sourceImageUrl: typeof it.thumbnail_url === 'string' && it.thumbnail_url.trim() ? it.thumbnail_url.trim() : null,
    name: it.name,
    nameNormalized: normalize(it.name),
    description: it.description?.trim() ? it.description.trim() : null, // never invented
    addressLine: it.address ?? null,
    city: it.city,
    countryCode: 'VN',
    lat: it.lat ?? null,
    lng: it.lng ?? null,
    openingHours: hoursOf(it.opening_hours) ?? undefined,
    ratingAvg: it.rating != null ? Number(it.rating) : null,
    ratingCount: it.reviews_count != null ? Math.round(Number(it.reviews_count)) : null,
    sourceFetchedAt: fetchedAt,
    freshness: 'FRESH',
    status: 'ACTIVE',
  };
}

async function setLocation(table, id, it) {
  if (it.lat == null || it.lng == null) return;
  try {
    await prisma.$executeRawUnsafe(
      `UPDATE "${table}" SET location = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography WHERE id = $3::uuid`,
      Number(it.lng), Number(it.lat), id);
  } catch (e) {
    // PostGIS column optional for catalog reads; lat/lng already stored.
  }
}

async function recordSource(entityType, entityId, it) {
  const payloadHash = createHash('sha256').update(JSON.stringify([it.place_id, it.name, it.rating, it.reviews_count])).digest('hex');
  const data = {
    fetchedAt, payloadHash,
    raw: { provider: 'SERPAPI', engine: 'google_maps', google_types: safeJson(it.google_types) },
  };
  const existing = await prisma.dataSource.findFirst({ where: { entityType, entityId, source: 'GOOGLE_PLACES' } });
  if (existing) await prisma.dataSource.update({ where: { id: existing.id }, data });
  else await prisma.dataSource.create({ data: { entityType, entityId, source: 'GOOGLE_PLACES', externalId: it.place_id, ...data } });
}

const safeJson = (s) => { try { return JSON.parse(s); } catch { return []; } };

const counts = { place: { created: 0, updated: 0 }, restaurant: { created: 0, updated: 0 }, skipped: 0 };
for (const it of items) {
  if (!it.place_id || it.group === 'stay' || it.type === 'ACCOMMODATION' || !it.city) { counts.skipped++; continue; }
  const base = common(it);
  const source = 'GOOGLE_PLACES';
  if (RESTAURANT_GROUPS.has(it.group)) {
    const priceRange = it.price_level ? '$'.repeat(Math.min(4, Math.max(1, Number(it.price_level)))) : null;
    const data = { ...base, cuisineTypes: safeJson(it.google_types), priceRange };
    const found = await prisma.restaurant.findFirst({ where: { source, externalId: it.place_id } });
    let id;
    if (found) {
      id = (await prisma.restaurant.update({ where: { id: found.id }, data })).id; counts.restaurant.updated++;
    } else {
      id = (await prisma.restaurant.create({ data: { ...data, source, externalId: it.place_id, slug: slugOf(it.place_id) } })).id; counts.restaurant.created++;
    }
    await setLocation('restaurants', id, it);
    await recordSource('RESTAURANT', id, it);
  } else {
    const data = { ...base, category: it.group.toUpperCase(), priceLevel: it.price_level ? Math.round(Number(it.price_level)) : null };
    const found = await prisma.place.findFirst({ where: { source, externalId: it.place_id } });
    let id;
    if (found) {
      id = (await prisma.place.update({ where: { id: found.id }, data })).id; counts.place.updated++;
    } else {
      id = (await prisma.place.create({ data: { ...data, source, externalId: it.place_id, slug: slugOf(it.place_id) } })).id; counts.place.created++;
    }
    await setLocation('places', id, it);
    await recordSource('PLACE', id, it);
  }
}
console.log(JSON.stringify({ total: items.length, ...counts }));
await prisma.$disconnect();
