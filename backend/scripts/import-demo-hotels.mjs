#!/usr/bin/env node
/**
 * Imports researched lodging venues (real Google Maps facts + real photos) as DEMO partner
 * listings so the web has bookable partner stays. Everything the research could not find is
 * left empty (no invented price/rating). Idempotent per venue (keyed by google_place_id).
 *
 *   node --env-file=.env.local scripts/import-demo-hotels.mjs <dir containing hotels.json + photos/> [--dry]
 *
 * Self-approval: partner = ACTIVE, accommodation = ACTIVE + VERIFIED + VIVUGO_BOOKABLE with a
 * passed readiness check, 180 days of rates/inventory. Every listing carries an explicit
 * "Dữ liệu minh họa" policy line so the data origin stays visible.
 */
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';

const [dir, ...flags] = process.argv.slice(2);
const DRY = flags.includes('--dry');
if (!dir) {
  console.error('usage: import-demo-hotels.mjs <dir> [--dry]');
  process.exit(2);
}

const prisma = new PrismaClient();
const CLOUD = process.env.CLOUDINARY_CLOUD_NAME;
const KEY = process.env.CLOUDINARY_API_KEY;
const SECRET = process.env.CLOUDINARY_API_SECRET;
const TYPES = new Set(['HOTEL', 'HOMESTAY', 'VILLA', 'RESORT', 'HOSTEL', 'APARTMENT', 'GUESTHOUSE']);
const ROOM_UNITS = 5;
const WINDOW_DAYS = 180;

const day = (offset) => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offset);
  return d;
};

/** JPEG dimensions from the SOF marker (no dependency). */
function jpegSize(buffer) {
  let i = 2;
  while (i < buffer.length) {
    if (buffer[i] !== 0xff) return null;
    const marker = buffer[i + 1];
    const length = buffer.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: buffer.readUInt16BE(i + 5), width: buffer.readUInt16BE(i + 7) };
    }
    i += 2 + length;
  }
  return null;
}

async function uploadPhoto(file, publicId) {
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { folder: 'vivugo/demo-hotels', public_id: publicId, timestamp };
  const signature = createHash('sha1')
    .update(
      Object.keys(params)
        .sort()
        .map((k) => `${k}=${params[k]}`)
        .join('&') + SECRET,
    )
    .digest('hex');
  const bytes = readFileSync(file);
  const form = new FormData();
  form.set('file', new Blob([bytes], { type: 'image/jpeg' }), publicId + '.jpg');
  for (const [k, v] of Object.entries({ ...params, api_key: KEY, signature })) form.set(k, String(v));
  const response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`, { method: 'POST', body: form });
  const body = await response.json();
  if (!response.ok) throw new Error(`cloudinary ${response.status}: ${body?.error?.message ?? 'upload failed'}`);
  return { ...body, size: jpegSize(bytes) };
}

const venues = JSON.parse(readFileSync(join(dir, 'hotels.json'), 'utf8'));
let created = 0;
let skipped = 0;

for (const v of venues) {
  const label = `${v.slug} (${v.city})`;
  const photos = (v.photos ?? []).filter((p) => p.file && existsSync(join(dir, p.file.startsWith('photos') ? p.file : join('photos', p.file))));
  if (!TYPES.has(v.type) || !Number.isFinite(v.priceFromVnd) || v.priceFromVnd <= 0 || photos.length < 2 || !Number.isFinite(v.lat) || !Number.isFinite(v.lng)) {
    console.log('SKIP ', label, '- missing type/price/photos/coordinates');
    skipped++;
    continue;
  }
  if (DRY) {
    console.log('DRY  ', label, `${v.type} ${v.priceFromVnd}đ photos=${photos.length}`);
    continue;
  }

  const googlePlaceId = `demo-partner-${v.slug}`;
  const user = await prisma.user.upsert({
    where: { firebaseUid: `seed:demo-partner:${v.slug}` },
    update: { displayName: v.name, primaryRole: 'PARTNER', status: 'ACTIVE' },
    create: {
      firebaseUid: `seed:demo-partner:${v.slug}`,
      email: `partner.${v.slug}@seed.vivugo.invalid`,
      displayName: v.name,
      primaryRole: 'PARTNER',
      status: 'ACTIVE',
    },
  });
  await prisma.userRoleAssignment.upsert({
    where: { userId_role: { userId: user.id, role: 'PARTNER' } },
    update: {},
    create: { userId: user.id, role: 'PARTNER' },
  });
  const partner = await prisma.partnerProfile.upsert({
    where: { userId: user.id },
    update: { businessName: v.name, status: 'ACTIVE', verifiedAt: new Date() },
    create: { userId: user.id, businessName: v.name, contactPhone: v.phone ?? null, status: 'ACTIVE', verifiedAt: new Date() },
  });

  const rating =
    Number.isFinite(v.ratingAvg) && v.reviewCount ? ` ${v.ratingAvg}/5 từ ${v.reviewCount} đánh giá trên Google Maps.` : '';
  const data = {
    name: v.name,
    nameNormalized: v.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase(),
    type: v.type,
    description: `${v.description ?? ''}${rating}`.trim() || null,
    addressLine: v.addressLine ?? null,
    ward: v.ward ?? null,
    district: v.district ?? null,
    city: v.city,
    lat: v.lat,
    lng: v.lng,
    googlePlaceId,
    source: 'VIVUGO',
    partnerId: partner.id,
    verificationStatus: 'VERIFIED',
    status: 'ACTIVE',
    bookability: 'VIVUGO_BOOKABLE',
    readinessPassedAt: new Date(),
    amenities: Array.isArray(v.amenities) ? v.amenities.map(String) : [],
    checkInTime: v.checkInTime ?? null,
    checkOutTime: v.checkOutTime ?? null,
    freshness: 'FRESH',
  };
  const existing = await prisma.accommodation.findFirst({ where: { googlePlaceId } });
  const accommodation = existing
    ? await prisma.accommodation.update({ where: { id: existing.id }, data })
    : await prisma.accommodation.create({ data: { slug: v.slug, ...data } });
  await prisma.$executeRaw`UPDATE accommodations SET location = ST_SetSRID(ST_MakePoint(${v.lng}, ${v.lat}), 4326)::geography WHERE id = ${accommodation.id}::uuid`;

  // One room type at the price found for a standard double; no invented tiers or surcharges.
  let room = await prisma.roomType.findFirst({ where: { accommodationId: accommodation.id, deletedAt: null } });
  const roomData = {
    name: 'Phòng tiêu chuẩn',
    description: `Giá tham khảo từ ${v.priceSource ?? 'nguồn công khai'}${v.priceDate ? ` (${v.priceDate})` : ''}.`,
    maxOccupancy: 2,
    maxAdults: 2,
    maxChildren: 1,
    basePriceMinor: BigInt(Math.trunc(v.priceFromVnd)),
    currency: 'VND',
    totalUnits: ROOM_UNITS,
    status: 'ACTIVE',
    amenities: [],
  };
  room = room
    ? await prisma.roomType.update({ where: { id: room.id }, data: roomData })
    : await prisma.roomType.create({ data: { accommodationId: accommodation.id, ...roomData } });
  // Bulk replace the rolling window (per-day upserts over the network took minutes per venue).
  // Only untouched future rows are rewritten; booked/held units are never reset.
  const dates = Array.from({ length: WINDOW_DAYS }, (_, offset) => day(offset));
  const price = BigInt(Math.trunc(v.priceFromVnd));
  await prisma.roomRate.deleteMany({ where: { roomTypeId: room.id, stayDate: { gte: dates[0] } } });
  await prisma.roomRate.createMany({
    data: dates.map((stayDate) => ({ roomTypeId: room.id, stayDate, priceMinor: price, currency: 'VND' })),
    skipDuplicates: true,
  });
  await prisma.roomInventory.createMany({
    data: dates.map((stayDate) => ({ roomTypeId: room.id, stayDate, totalUnits: ROOM_UNITS })),
    skipDuplicates: true,
  });
  await prisma.roomInventory.updateMany({
    where: { roomTypeId: room.id, stayDate: { gte: dates[0] } },
    data: { totalUnits: ROOM_UNITS },
  });

  await prisma.accommodationPolicy.deleteMany({ where: { accommodationId: accommodation.id } });
  await prisma.accommodationPolicy.createMany({
    data: [
      {
        accommodationId: accommodation.id,
        type: 'CANCELLATION',
        title: 'Hủy phòng',
        description: 'Điều kiện hủy theo quy định của cơ sở lưu trú; liên hệ cơ sở để được hỗ trợ.',
        isRefundable: false,
      },
      ...(v.checkInTime || v.checkOutTime
        ? [{ accommodationId: accommodation.id, type: 'CHECK_IN_CHECK_OUT', title: 'Nhận/trả phòng', description: `Nhận phòng ${v.checkInTime ?? 'theo thỏa thuận'} · trả phòng ${v.checkOutTime ?? 'theo thỏa thuận'}.` }]
        : []),
      {
        accommodationId: accommodation.id,
        type: 'OTHER',
        title: 'Dữ liệu minh họa',
        description: `Thông tin và ảnh được tổng hợp từ nguồn công khai${v.googleMapsUrl ? ` (${v.googleMapsUrl})` : ''} để phục vụ demo VivuGo; chưa phải thỏa thuận đối tác thật.`,
      },
    ],
  });
  await prisma.listingReadinessCheck.create({ data: { accommodationId: accommodation.id, passed: true } });

  const hasMedia = await prisma.mediaAsset.count({ where: { ownerType: 'ACCOMMODATION', ownerId: accommodation.id, deletedAt: null } });
  if (hasMedia === 0) {
    let order = 0;
    for (const photo of photos) {
      const path = join(dir, photo.file.startsWith('photos') ? photo.file : join('photos', photo.file));
      try {
        const uploaded = await uploadPhoto(path, `${v.slug}-${order + 1}`);
        await prisma.mediaAsset.create({
          data: {
            ownerType: 'ACCOMMODATION',
            ownerId: accommodation.id,
            cloudinaryPublicId: uploaded.public_id,
            secureUrl: uploaded.secure_url,
            resourceType: 'image',
            format: uploaded.format ?? 'jpg',
            width: uploaded.width ?? uploaded.size?.width ?? null,
            height: uploaded.height ?? uploaded.size?.height ?? null,
            bytes: uploaded.bytes ? BigInt(uploaded.bytes) : null,
            sortOrder: order,
            moderationState: 'APPROVED',
            isCover: order === 0,
            moderatedAt: new Date(),
          },
        });
        order++;
      } catch (error) {
        console.log('  photo failed', photo.file, error.message);
      }
    }
    if (order === 0) {
      // No photo stored: a bookable listing must have media, so keep it out of booking.
      await prisma.accommodation.update({ where: { id: accommodation.id }, data: { bookability: 'DISCOVERY_ONLY' } });
    }
  }
  console.log('OK   ', label, `${v.type} ${v.priceFromVnd}đ`);
  created++;
}

console.log(`done: imported ${created}, skipped ${skipped}${DRY ? ' (dry run)' : ''}`);
await prisma.$disconnect();
