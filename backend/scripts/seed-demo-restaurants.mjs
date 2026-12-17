#!/usr/bin/env node
/**
 * Sample partner restaurants so table booking can be demonstrated end to end.
 * The names are made up (no real business is presented as a partner), there are no invented
 * ratings or phone numbers, and each description says the listing is a sample.
 * Idempotent: keyed by (source VIVUGO, externalId).
 *
 *   node --env-file=.env.local scripts/seed-demo-restaurants.mjs [--own "<partner business name>"]
 *
 * --own gives the first restaurant to an existing partner account, so that account can
 * confirm or decline the bookings in the partner site.
 */
import { createHash } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const CLOUD = process.env.CLOUDINARY_CLOUD_NAME;
const KEY = process.env.CLOUDINARY_API_KEY;
const SECRET = process.env.CLOUDINARY_API_SECRET;
const ownAt = process.argv.indexOf('--own');
const OWN = ownAt > 0 ? process.argv[ownAt + 1] : null;

const SETTINGS = {
  enabled: true,
  slots: ['11:00', '11:30', '12:00', '12:30', '18:00', '18:30', '19:00', '19:30', '20:00'],
  seatsPerSlot: 30,
  maxPartySize: 10,
  daysAhead: 30,
  minNoticeHours: 2,
};

const RESTAURANTS = [
  {
    slug: 'bep-que-xu-quang', name: 'Bếp Quê Xứ Quảng', city: 'Đà Nẵng',
    address: 'Đường Trần Phú, Hải Châu', lat: 16.0678, lng: 108.2231,
    cuisine: ['Đặc sản miền Trung', 'Mì Quảng'], price: '60.000–200.000đ', hours: '09:00–21:30',
    text: 'Mì Quảng, bánh tráng cuốn thịt heo và các món nhà làm kiểu Quảng Nam, không gian thoáng cho gia đình và nhóm bạn.',
    photos: ['1504674900247-0877df9cc836', '1555396273-367ea4eb4db5'],
  },
  {
    slug: 'song-chieu-my-khe', name: 'Sóng Chiều Mỹ Khê', city: 'Đà Nẵng',
    address: 'Đường Võ Nguyên Giáp, Sơn Trà', lat: 16.0655, lng: 108.2462,
    cuisine: ['Hải sản'], price: '150.000–500.000đ', hours: '10:00–23:00',
    text: 'Hải sản chọn tại bể, bàn ngoài hiên nhìn ra biển Mỹ Khê, hợp ăn tối ngắm hoàng hôn.',
    photos: ['1559339352-11d035aa65de', '1615141982883-c7ad0e69fd62'],
  },
  {
    slug: 'vuon-tre-hoi-an', name: 'Vườn Tre Hội An', city: 'Hội An',
    address: 'Đường Cửa Đại, Cẩm Châu', lat: 15.8805, lng: 108.3415,
    cuisine: ['Món Việt', 'Món chay'], price: '80.000–250.000đ', hours: '10:00–22:00',
    text: 'Quán sân vườn yên tĩnh cách phố cổ vài phút, có cà ri, cơm gà và nhiều món chay.',
    photos: ['1552566626-52f8b828add9', '1559847844-5315695dadae'],
  },
  {
    slug: 'den-long-ben-song', name: 'Đèn Lồng Bên Sông', city: 'Hội An',
    address: 'Đường Bạch Đằng, phố cổ', lat: 15.8769, lng: 108.3275,
    cuisine: ['Cao lầu', 'Đặc sản Hội An'], price: '70.000–220.000đ', hours: '09:00–22:00',
    text: 'Cao lầu, hoành thánh, bánh bao bánh vạc; buổi tối có bàn nhìn ra sông Hoài và đèn lồng.',
    photos: ['1503764654157-72d979d9af2f', '1517248135467-4c7edcad34c4'],
  },
  {
    slug: 'com-cung-dinh-huong-giang', name: 'Cơm Cung Đình Hương Giang', city: 'Huế',
    address: 'Đường Lê Lợi, Vĩnh Ninh', lat: 16.4637, lng: 107.5858,
    cuisine: ['Ẩm thực Huế', 'Cơm cung đình'], price: '150.000–450.000đ', hours: '10:30–21:30',
    text: 'Mâm cơm Huế bày theo lối cung đình, bún bò và bánh Huế, có phòng riêng cho đoàn nhỏ.',
    photos: ['1414235077428-338989a2e8c0', '1582878826629-29b7ad1cdc43'],
  },
  {
    slug: 'tiem-chay-sen-hue', name: 'Tiệm Chay Sen Huế', city: 'Huế',
    address: 'Đường Hàn Thuyên, Thuận Thành', lat: 16.4712, lng: 107.5771,
    cuisine: ['Món chay'], price: '50.000–150.000đ', hours: '07:00–21:00',
    text: 'Cơm chay, bún và chè sen theo vị Huế, gần Đại Nội, giá dễ chịu.',
    photos: ['1512621776951-a57141f2eefd', '1547592180-85f173990554'],
  },
];

const plain = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();

/** Cloudinary fetches the remote picture itself, so nothing is stored on this machine. */
async function uploadFromUrl(url, publicId) {
  const params = { folder: 'vivugo/demo-restaurants', public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  const toSign = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&');
  const form = new FormData();
  form.set('file', url);
  form.set('api_key', KEY);
  form.set('signature', createHash('sha1').update(toSign + SECRET).digest('hex'));
  for (const [k, v] of Object.entries(params)) form.set(k, String(v));
  const response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`, { method: 'POST', body: form });
  const body = await response.json();
  if (!response.ok) throw new Error(`cloudinary ${response.status}: ${body?.error?.message ?? 'upload failed'}`);
  return body;
}

async function seedPartner(r) {
  const user = await prisma.user.upsert({
    where: { firebaseUid: `seed:demo-restaurant:${r.slug}` },
    update: {},
    create: {
      firebaseUid: `seed:demo-restaurant:${r.slug}`,
      email: `partner.${r.slug}@seed.vivugo.invalid`,
      displayName: r.name,
      primaryRole: 'PARTNER',
      status: 'ACTIVE',
    },
  });
  await prisma.userRoleAssignment.upsert({
    where: { userId_role: { userId: user.id, role: 'PARTNER' } },
    update: {},
    create: { userId: user.id, role: 'PARTNER' },
  });
  return prisma.partnerProfile.upsert({
    where: { userId: user.id },
    update: {},
    create: { userId: user.id, businessName: r.name, status: 'ACTIVE', verifiedAt: new Date() },
  });
}

try {
  if (!CLOUD || !KEY || !SECRET) throw new Error('Missing Cloudinary settings in the env file.');
  const own = OWN ? await prisma.partnerProfile.findFirst({ where: { businessName: OWN, status: 'ACTIVE' } }) : null;
  if (OWN && !own) throw new Error(`No active partner named "${OWN}".`);

  for (const [index, r] of RESTAURANTS.entries()) {
    const key = { source: 'VIVUGO', externalId: `demo-restaurant-${r.slug}` };
    const existing = await prisma.restaurant.findUnique({ where: { source_externalId: key } });
    const partner = existing ? null : index === 0 && own ? own : await seedPartner(r);
    const data = {
      name: r.name,
      nameNormalized: plain(r.name),
      description: `${r.text} (Nhà hàng mẫu trên VivuGo để chạy thử chức năng đặt bàn.)`,
      cuisineTypes: r.cuisine,
      priceRange: r.price,
      addressLine: r.address,
      city: r.city,
      lat: r.lat,
      lng: r.lng,
      openingHours: { text: r.hours },
      reservationSettings: SETTINGS,
      partnerStatus: 'ACTIVE',
      status: 'ACTIVE',
      freshness: 'FRESH',
      sourceFetchedAt: new Date(),
    };
    const row = existing
      ? await prisma.restaurant.update({ where: { id: existing.id }, data })
      : await prisma.restaurant.create({ data: { ...key, slug: r.slug, partnerId: partner.id, ...data } });
    await prisma.$executeRaw`UPDATE restaurants SET location = ST_SetSRID(ST_MakePoint(${r.lng}, ${r.lat}), 4326)::geography WHERE id = ${row.id}::uuid`;

    const have = await prisma.mediaAsset.count({ where: { ownerType: 'RESTAURANT', ownerId: row.id, deletedAt: null } });
    for (let i = have; i < r.photos.length; i++) {
      const up = await uploadFromUrl(`https://images.unsplash.com/photo-${r.photos[i]}?w=1400&q=80&fm=jpg`, `${r.slug}-${i + 1}`);
      await prisma.mediaAsset.create({
        data: {
          ownerType: 'RESTAURANT',
          ownerId: row.id,
          cloudinaryPublicId: up.public_id,
          secureUrl: up.secure_url,
          resourceType: 'image',
          format: up.format ?? 'jpg',
          width: up.width ?? null,
          height: up.height ?? null,
          bytes: up.bytes ? BigInt(up.bytes) : null,
          sortOrder: i,
          isCover: i === 0,
          moderationState: 'APPROVED',
          moderatedAt: new Date(),
        },
      });
    }
    console.log(existing ? 'UPDATED' : 'CREATED', r.name, `(${r.city})`, partner && partner === own ? `-> ${OWN}` : '');
  }
} finally {
  await prisma.$disconnect();
}
