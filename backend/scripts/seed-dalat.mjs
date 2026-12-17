#!/usr/bin/env node
/**
 * Fills the catalog for Đà Lạt so it works without spending search quota during a demo.
 *  - real places, restaurants and lodging from Google Maps (3 SerpApi searches), view only;
 *  - sample partner stays and restaurants (made-up names, said to be samples) that can be booked.
 * Idempotent.
 *
 *   node --env-file=.env.local scripts/seed-dalat.mjs [--own "<partner business name>"] [--no-search]
 *
 * --own gives the first sample stay and restaurant to an existing partner account.
 */
import { createHash } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const { CLOUDINARY_CLOUD_NAME: CLOUD, CLOUDINARY_API_KEY: KEY, CLOUDINARY_API_SECRET: SECRET } = process.env;
const ownAt = process.argv.indexOf('--own');
const OWN = ownAt > 0 ? process.argv[ownAt + 1] : null;
const CITY = 'Đà Lạt';
const WINDOW_DAYS = 180;
const UNITS = 5;

const plain = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
const slugify = (s, id) => `${plain(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)}-${createHash('sha1').update(id).digest('hex').slice(0, 6)}`;
const unsplash = (id) => `https://images.unsplash.com/photo-${id}?w=1400&q=80&fm=jpg`;

async function search(q) {
  for (const key of [process.env.SERPAPI_API_KEY_2, process.env.SERPAPI_API_KEY].filter(Boolean)) {
    const params = new URLSearchParams({ engine: 'google_maps', type: 'search', hl: 'vi', q, ll: '@11.9404,108.4383,13z', api_key: key.trim() });
    const res = await fetch(`https://serpapi.com/search.json?${params}`);
    if (res.ok) return ((await res.json()).local_results ?? []).filter((p) => p.title && p.gps_coordinates && p.thumbnail);
  }
  throw new Error('No search quota left.');
}
const bigger = (url) => url.replace(/=w\d+-h\d+[^/]*$/, '=w1000-h750-k-no');

async function upload(url, publicId) {
  const params = { folder: 'vivugo/dalat', public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  const toSign = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&');
  const form = new FormData();
  form.set('file', url);
  form.set('api_key', KEY);
  form.set('signature', createHash('sha1').update(toSign + SECRET).digest('hex'));
  for (const [k, v] of Object.entries(params)) form.set(k, String(v));
  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`, { method: 'POST', body: form });
  const body = await res.json();
  if (!res.ok) throw new Error(`cloudinary ${res.status}: ${body?.error?.message ?? 'upload failed'}`);
  return body;
}

async function addPhotos(ownerType, ownerId, slug, urls) {
  const have = await prisma.mediaAsset.count({ where: { ownerType, ownerId, deletedAt: null } });
  let added = have;
  for (let i = have; i < urls.length; i++) {
    try {
      const up = await upload(urls[i], `${slug}-${i + 1}`);
      await prisma.mediaAsset.create({
        data: {
          ownerType, ownerId, cloudinaryPublicId: up.public_id, secureUrl: up.secure_url, resourceType: 'image',
          format: up.format ?? 'jpg', width: up.width ?? null, height: up.height ?? null, bytes: up.bytes ? BigInt(up.bytes) : null,
          sortOrder: i, isCover: i === 0, moderationState: 'APPROVED', moderatedAt: new Date(),
        },
      });
      added++;
    } catch (error) {
      console.log('  photo skipped:', slug, error.message);
    }
  }
  return added;
}

const point = (table, id, lat, lng) =>
  prisma.$executeRawUnsafe(`UPDATE ${table} SET location = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography WHERE id = $3::uuid`, lng, lat, id);

/** Real venues from Google Maps: facts and picture as published there; nothing is bookable. */
async function importGoogle() {
  const base = (p) => {
    const externalId = p.data_id ?? p.place_id;
    return {
      key: { source: 'GOOGLE_PLACES', externalId },
      data: {
        name: p.title, nameNormalized: plain(p.title), addressLine: p.address ?? null, city: CITY,
        lat: p.gps_coordinates.latitude, lng: p.gps_coordinates.longitude,
        ratingAvg: p.rating ?? null, ratingCount: p.reviews ?? null,
        sourceImageUrl: bigger(p.thumbnail), description: p.description ?? p.type ?? null,
        freshness: 'FRESH', sourceFetchedAt: new Date(), status: 'ACTIVE',
      },
      slug: slugify(p.title, externalId),
    };
  };
  for (const [kind, query] of [['place', 'địa điểm du lịch Đà Lạt'], ['restaurant', 'nhà hàng quán ăn ngon Đà Lạt']]) {
    const rows = await search(query);
    for (const p of rows) {
      const { key, data, slug } = base(p);
      const extra = kind === 'place' ? { category: p.type ?? null } : { cuisineTypes: p.type ? [p.type] : [] };
      const row = await prisma[kind].upsert({ where: { source_externalId: key }, update: { ...data, ...extra }, create: { ...key, slug, ...data, ...extra } });
      await point(`${kind}s`, row.id, data.lat, data.lng);
    }
    console.log(kind, rows.length);
  }
  const hotels = (await search('khách sạn homestay Đà Lạt')).slice(0, 12);
  for (const p of hotels) {
    const googlePlaceId = p.data_id ?? p.place_id;
    const { data } = base(p);
    const label = `${p.type ?? ''} ${p.title}`.toLowerCase();
    const type = /homestay/.test(label) ? 'HOMESTAY' : /villa|biệt thự/.test(label) ? 'VILLA' : /resort/.test(label) ? 'RESORT' : /hostel/.test(label) ? 'HOSTEL' : /nhà nghỉ|guest/.test(label) ? 'GUESTHOUSE' : 'HOTEL';
    const stay = {
      name: data.name, nameNormalized: data.nameNormalized, type, description: data.description,
      addressLine: data.addressLine, city: CITY, lat: data.lat, lng: data.lng, googlePlaceId, source: 'GOOGLE_PLACES',
      ratingAvg: data.ratingAvg, reviewCount: data.ratingCount ?? 0, status: 'ACTIVE', bookability: 'DISCOVERY_ONLY', freshness: 'FRESH',
    };
    const existing = await prisma.accommodation.findFirst({ where: { googlePlaceId } });
    const row = existing
      ? await prisma.accommodation.update({ where: { id: existing.id }, data: stay })
      : await prisma.accommodation.create({ data: { slug: slugify(p.title, googlePlaceId), ...stay } });
    await point('accommodations', row.id, data.lat, data.lng);
    await addPhotos('ACCOMMODATION', row.id, row.slug, [data.sourceImageUrl]);
  }
  console.log('lodging', hotels.length);
}

const STAYS = [
  { slug: 'doi-thong-homestay', name: 'Đồi Thông Homestay', type: 'HOMESTAY', price: 450000, lat: 11.9362, lng: 108.4411, address: 'Đường Trần Hưng Đạo, Phường 10',
    text: 'Homestay nhà gỗ giữa rừng thông, có ban công ngắm sương buổi sớm và bếp dùng chung.', photos: ['1449158743715-0a90ebb6d2d8', '1505693416388-ac5ce068fe85'] },
  { slug: 'suong-mai-villa', name: 'Sương Mai Villa', type: 'VILLA', price: 1400000, lat: 11.9510, lng: 108.4560, address: 'Đường Khe Sanh, Phường 10',
    text: 'Villa sân vườn cho gia đình và nhóm bạn, có phòng khách lò sưởi và sân nướng.', photos: ['1564013799919-ab600027ffc6', '1522708323590-d24dbb6b0267'] },
  { slug: 'nha-nghi-thong-xanh', name: 'Nhà Nghỉ Thông Xanh', type: 'GUESTHOUSE', price: 280000, lat: 11.9421, lng: 108.4343, address: 'Đường Phan Đình Phùng, Phường 2',
    text: 'Nhà nghỉ gọn gàng gần chợ Đà Lạt, phòng đôi giá dễ chịu, có chỗ để xe máy.', photos: ['1611892440504-42a792e24d32', '1582719478250-c89cae4dc85b'] },
];

const RESTAURANTS = [
  { slug: 'lau-ga-la-e-doi-may', name: 'Lẩu Gà Lá É Đồi Mây', lat: 11.9398, lng: 108.4472, address: 'Đường Ba Tháng Tư, Phường 3', cuisine: ['Lẩu', 'Đặc sản Đà Lạt'], price: '150.000–350.000đ', hours: '10:00–22:00',
    text: 'Lẩu gà lá é nóng hổi hợp tiết trời lạnh, rau vườn Đà Lạt đầy đặn.', photos: ['1504674900247-0877df9cc836', '1555396273-367ea4eb4db5'] },
  { slug: 'quan-nuong-suong-dem', name: 'Quán Nướng Sương Đêm', lat: 11.9445, lng: 108.4369, address: 'Đường Nguyễn Văn Trỗi, Phường 2', cuisine: ['Đồ nướng'], price: '120.000–300.000đ', hours: '16:00–23:30',
    text: 'Đồ nướng than và sữa đậu nành nóng, bàn ngoài trời cho buổi tối se lạnh.', photos: ['1528605248644-14dd04022da1', '1600891964599-f61ba0e24092'] },
  { slug: 'vuon-dau-bistro', name: 'Vườn Dâu Bistro', lat: 11.9557, lng: 108.4498, address: 'Đường Mai Anh Đào, Phường 8', cuisine: ['Món Âu', 'Cà phê'], price: '80.000–250.000đ', hours: '07:30–21:00',
    text: 'Quán trong nhà kính giữa vườn dâu, có bữa sáng, món Âu nhẹ và nước ép tươi.', photos: ['1517248135467-4c7edcad34c4', '1559847844-5315695dadae'] },
];

const SETTINGS = { enabled: true, slots: ['11:00', '11:30', '12:00', '12:30', '18:00', '18:30', '19:00', '19:30', '20:00'], seatsPerSlot: 30, maxPartySize: 10, daysAhead: 30, minNoticeHours: 2 };

async function samplePartner(slug, name) {
  const user = await prisma.user.upsert({
    where: { firebaseUid: `seed:demo-dalat:${slug}` },
    update: {},
    create: { firebaseUid: `seed:demo-dalat:${slug}`, email: `partner.${slug}@seed.vivugo.invalid`, displayName: name, primaryRole: 'PARTNER', status: 'ACTIVE' },
  });
  await prisma.userRoleAssignment.upsert({ where: { userId_role: { userId: user.id, role: 'PARTNER' } }, update: {}, create: { userId: user.id, role: 'PARTNER' } });
  return prisma.partnerProfile.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id, businessName: name, status: 'ACTIVE', verifiedAt: new Date() } });
}

async function seedStay(s, own) {
  const googlePlaceId = `demo-partner-${s.slug}`;
  const existing = await prisma.accommodation.findFirst({ where: { googlePlaceId } });
  const data = {
    name: s.name, nameNormalized: plain(s.name), type: s.type, description: `${s.text} (Chỗ ở mẫu trên VivuGo để chạy thử đặt phòng.)`,
    addressLine: s.address, city: CITY, lat: s.lat, lng: s.lng, googlePlaceId, source: 'VIVUGO', verificationStatus: 'VERIFIED',
    status: 'ACTIVE', bookability: 'VIVUGO_BOOKABLE', readinessPassedAt: new Date(), checkInTime: '14:00', checkOutTime: '12:00', freshness: 'FRESH',
    amenities: ['wifi', 'parking'],
  };
  const stay = existing
    ? await prisma.accommodation.update({ where: { id: existing.id }, data })
    : await prisma.accommodation.create({ data: { slug: s.slug, partnerId: (own ?? (await samplePartner(s.slug, s.name))).id, ...data } });
  await point('accommodations', stay.id, s.lat, s.lng);
  let room = await prisma.roomType.findFirst({ where: { accommodationId: stay.id, deletedAt: null } });
  if (!room) {
    room = await prisma.roomType.create({
      data: { accommodationId: stay.id, name: 'Phòng tiêu chuẩn', maxOccupancy: 2, maxAdults: 2, maxChildren: 1, basePriceMinor: BigInt(s.price), currency: 'VND', totalUnits: UNITS, status: 'ACTIVE', amenities: [] },
    });
  }
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const dates = Array.from({ length: WINDOW_DAYS }, (_, i) => new Date(today.getTime() + i * 86_400_000));
  await prisma.roomRate.createMany({ data: dates.map((stayDate) => ({ roomTypeId: room.id, stayDate, priceMinor: BigInt(s.price), currency: 'VND' })), skipDuplicates: true });
  await prisma.roomInventory.createMany({ data: dates.map((stayDate) => ({ roomTypeId: room.id, stayDate, totalUnits: UNITS })), skipDuplicates: true });
  if (!existing) {
    await prisma.accommodationPolicy.createMany({
      data: [
        { accommodationId: stay.id, type: 'CANCELLATION', title: 'Hủy phòng', description: 'Liên hệ cơ sở để được hỗ trợ hủy phòng.', isRefundable: false },
        { accommodationId: stay.id, type: 'OTHER', title: 'Dữ liệu minh họa', description: 'Chỗ ở mẫu phục vụ demo VivuGo; chưa phải cơ sở kinh doanh thật.' },
      ],
    });
    await prisma.listingReadinessCheck.create({ data: { accommodationId: stay.id, passed: true } });
  }
  const photos = await addPhotos('ACCOMMODATION', stay.id, s.slug, s.photos.map(unsplash));
  console.log('stay', s.name, `photos=${photos}`);
}

async function seedRestaurant(r, own) {
  const key = { source: 'VIVUGO', externalId: `demo-restaurant-${r.slug}` };
  const existing = await prisma.restaurant.findUnique({ where: { source_externalId: key } });
  const data = {
    name: r.name, nameNormalized: plain(r.name), description: `${r.text} (Nhà hàng mẫu trên VivuGo để chạy thử chức năng đặt bàn.)`,
    cuisineTypes: r.cuisine, priceRange: r.price, addressLine: r.address, city: CITY, lat: r.lat, lng: r.lng, openingHours: { text: r.hours },
    reservationSettings: SETTINGS, partnerStatus: 'ACTIVE', status: 'ACTIVE', freshness: 'FRESH', sourceFetchedAt: new Date(),
  };
  const row = existing
    ? await prisma.restaurant.update({ where: { id: existing.id }, data })
    : await prisma.restaurant.create({ data: { ...key, slug: r.slug, partnerId: (own ?? (await samplePartner(r.slug, r.name))).id, ...data } });
  await point('restaurants', row.id, r.lat, r.lng);
  const photos = await addPhotos('RESTAURANT', row.id, r.slug, r.photos.map(unsplash));
  console.log('restaurant', r.name, `photos=${photos}`);
}

try {
  if (!CLOUD || !KEY || !SECRET) throw new Error('Missing Cloudinary settings in the env file.');
  const own = OWN ? await prisma.partnerProfile.findFirst({ where: { businessName: OWN, status: 'ACTIVE' } }) : null;
  if (OWN && !own) throw new Error(`No active partner named "${OWN}".`);
  if (!process.argv.includes('--no-search')) await importGoogle();
  for (const [i, s] of STAYS.entries()) await seedStay(s, i === 0 ? own : null);
  for (const [i, r] of RESTAURANTS.entries()) await seedRestaurant(r, i === 0 ? own : null);
} finally {
  await prisma.$disconnect();
}
