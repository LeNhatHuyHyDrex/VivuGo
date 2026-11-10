import { PrismaClient } from '@prisma/client';
import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import dotenv from 'dotenv';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const salt = dotenv.parse(await readFile(path.join(root, 'ml/.env'))).SALT;
if (!salt) throw new Error('SALT is required in ml/.env');
const hash = id => createHash('sha256').update(salt + id).digest('hex');
const csv = (headers, rows) => [headers, ...rows].map(row => row.map(v => `"${String(v ?? '').replaceAll('"', '""')}"`).join(',')).join('\n') + '\n';
const prisma = new PrismaClient();
try {
  const events = await prisma.userInteraction.findMany({
    where: { user: { OR: [{ email: null }, { AND: [{ email: { not: { endsWith: '@vivugo.dev' } } }, { email: { not: { contains: 'qa.' } } }] }] } },
    select: { userId: true, entityType: true, entityId: true, event: true, surface: true, createdAt: true, user: { select: { preferences: { select: { travelStyles: true, budgetLevel: true } } } } },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  const entities = {};
  for (const [type, model] of [['PLACE', prisma.place], ['RESTAURANT', prisma.restaurant], ['ACCOMMODATION', prisma.accommodation]]) {
    const ids = [...new Set(events.filter(e => e.entityType === type).map(e => e.entityId))];
    const records = await model.findMany({ where: { id: { in: ids } } });
    for (const item of records) entities[`${type}:${item.id}`] = item;
  }
  const sourceRows = await prisma.dataSource.findMany({
    where: { source: 'GOOGLE_PLACES', entityId: { in: [...new Set(events.map(e => e.entityId))] }, externalId: { not: null } },
    select: { entityType: true, entityId: true, externalId: true }, orderBy: { fetchedAt: 'desc' },
  });
  const googleSources = new Map();
  for (const source of sourceRows) {
    const key = `${source.entityType}:${source.entityId}`;
    if (!googleSources.has(key)) googleSources.set(key, source.externalId);
 }
  const rows = [], prefs = new Map();
  for (const e of events) {
    const item = entities[`${e.entityType}:${e.entityId}`];
    if (!item) continue;
    const user = hash(e.userId);
    prefs.set(user, e.user.preferences);
    const google = (e.entityType === 'ACCOMMODATION' ? item.googlePlaceId : item.source === 'GOOGLE_PLACES' ? item.externalId : null) ?? googleSources.get(`${e.entityType}:${e.entityId}`);
    const categories = e.entityType === 'PLACE' ? [item.category].filter(Boolean) : e.entityType === 'RESTAURANT' ? item.cuisineTypes : [item.type];
    rows.push([user, e.entityType, e.entityId, item.slug, google, item.name, item.city, JSON.stringify(categories), item.lat, item.lng, item.ratingAvg, item.ratingCount ?? item.reviewCount, e.event, e.surface, e.createdAt.toISOString()]);
  }
  const dir = path.join(root, 'ml/data/processed');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'app_interactions.csv'), csv(['user_key','entity_type','entity_id','slug','place_id','name','city','categories','lat','lng','rating','rating_count','event','surface','created_at'], rows));
  await writeFile(path.join(dir, 'app_preferences.csv'), csv(['user_key','travelStyles','budgetLevel'], [...prefs].map(([u, p]) => [u, JSON.stringify(p?.travelStyles ?? []), p?.budgetLevel])));
  console.log(`Exported ${rows.length} interactions and ${prefs.size} preference records.`);
} catch (error) {
  const detail = String(error?.message ?? error).replace(/postgres(ql)?:\/\/\S+/g, '<db-url>').slice(-600);
  console.error('ML export failed. Check database access and schema.\n' + detail);
  process.exitCode = 1;
} finally { await prisma.$disconnect(); }
