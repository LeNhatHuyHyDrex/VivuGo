#!/usr/bin/env node

import { PrismaClient } from '@prisma/client';

if (process.env.SEED_DEMO !== 'true') {
  console.error('Refusing to seed. Set SEED_DEMO=true explicitly.');
  process.exit(2);
}

const prisma = new PrismaClient();

function futureDate(daysFromNow) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + daysFromNow);
  return date;
}

async function upsertReadinessCheck(accommodationId, passed, failedRules = []) {
  const latest = await prisma.listingReadinessCheck.findFirst({
    where: { accommodationId },
    orderBy: { checkedAt: 'desc' },
  });
  const data = { passed, failedRules };
  if (latest) {
    return prisma.listingReadinessCheck.update({ where: { id: latest.id }, data });
  }
  return prisma.listingReadinessCheck.create({
    data: { accommodationId, ...data },
  });
}

const permissionKeys = [
  'me.read.own',
  'me.update.own',
  'me.preferences.update.own',
  'notification.read.own',
  'push_token.manage.own',
  'media.upload.own',
  'media.moderate.global',
  'catalog.read.public',
  'place.manage.global',
  'restaurant.manage.global',
  'destination.manage.global',
  'accommodation.read.public',
  'availability.read.public',
  'map.read.public',
  'weather.read.public',
  'route.read.public',
  'favorite.manage.own',
  'review.create.own',
  'review.update.own',
  'report.create.own',
  'review.moderate.global',
  'report.resolve.global',
  'booking.create.own',
  'booking.read.own',
  'booking.read.property',
  'booking.read.global',
  'booking.cancel_request.own',
  'booking.cancel_decide.global',
  'booking.complete.own',
  'payment.create.own',
  'payment.read.own',
  'payment.read.global',
  'payment.reconcile.global',
  'promotion.read.public',
  'promotion.apply.own',
  'promotion.read.own_property',
  'promotion.manage.global',
  'claim.create.own',
  'claim.read.own',
  'claim.evidence.manage.own',
  'claim.submit.own',
  'claim.approve.global',
  'claim.reject.global',
  'claim.request_info.global',
  'accommodation.manage.own_property',
  'room.manage.own_property',
  'rate.manage.own_property',
  'inventory.manage.own_property',
  'accommodation.activate.own_property',
  'accommodation.suspend.global',
  'partner.customer.read.own_property',
  'partner.analytics.read.own_property',
  'trip.create.own',
  'trip.read.own',
  'trip.read.public',
  'trip.update.own',
  'trip.delete.own',
  'trip.publish.own',
  'trip.use.public',
  'trip.like.own',
  'comment.create.own',
  'follow.manage.own',
  'trip.moderate.global',
  'trip_group.manage.global',
  'trip.verify.system',
  'ai.plan.create.own',
  'ai.run.read.own',
  'ai.provider.manage.global',
  'ai.prompt.manage.global',
  'ai.tool_policy.manage.global',
  'ai.safety.manage.global',
  'ai.playground.run.global',
  'ai.run.read.global',
  'user.read.global',
  'user.manage.global',
  'role.manage.global',
  'audit.read.global',
  'settings.manage.global',
  'integration.read.global',
  'email_log.read.global',
  'notification_log.read.global',
  'analytics.read.global',
  'partner.apply.own',
  'partner.approve.global',
  'accommodation.approve.global',
  'restaurant.manage.own_property',
  'reservation.manage.own_property',
  'reservation.create.own',
  'restaurant.approve.global',
  'reservation.read.global',
  'news.create.own',
  'news.like.own',
  'news.create.own_property',
  'news.manage.global',
  'content.curate.global',
];

function permissionScope(key) {
  if (key.includes('.own_property') || key.endsWith('.property')) return 'PROPERTY';
  if (key.endsWith('.global') || key.endsWith('.system')) return 'GLOBAL';
  return 'OWN';
}

try {
  for (const key of permissionKeys) {
    await prisma.permission.upsert({
      where: { key },
      update: { scope: permissionScope(key) },
      create: { key, scope: permissionScope(key) },
    });
  }

  const permissionRows = await prisma.permission.findMany({
    where: { key: { in: permissionKeys } },
    select: { id: true, key: true },
  });
  const userKeys = permissionKeys.filter(
    (key) => key.endsWith('.public') || (key.endsWith('.own') && !key.startsWith('claim.'))
  );
  const partnerKeys = permissionKeys.filter(
    (key) =>
      userKeys.includes(key) ||
      (key.startsWith('claim.') && key.endsWith('.own')) ||
      key.includes('.own_property') ||
      key === 'booking.read.property'
  );
  const adminKeys = permissionKeys.filter(
    (key) => key.endsWith('.global') && !key.startsWith('ai.')
  );

  for (const [role, keys] of [
    ['USER', userKeys],
    ['PARTNER', partnerKeys],
    ['ADMIN', adminKeys],
    ['OWNER', permissionKeys],
  ]) {
    await prisma.rolePermission.createMany({
      data: permissionRows
        .filter((permission) => keys.includes(permission.key))
        .map((permission) => ({ role, permissionId: permission.id })),
      skipDuplicates: true,
    });
  }

  const user = await prisma.user.upsert({
    where: { firebaseUid: 'seed:vivugo-demo-user-v1' },
    update: {
      email: 'demo.user@seed.vivugo.invalid',
      displayName: 'VivuGo Demo User (seed)',
      primaryRole: 'USER',
      status: 'ACTIVE',
    },
    create: {
      firebaseUid: 'seed:vivugo-demo-user-v1',
      email: 'demo.user@seed.vivugo.invalid',
      displayName: 'VivuGo Demo User (seed)',
      primaryRole: 'USER',
      status: 'ACTIVE',
    },
  });

  await prisma.userRoleAssignment.upsert({
    where: { userId_role: { userId: user.id, role: 'USER' } },
    update: {},
    create: { userId: user.id, role: 'USER' },
  });

  await prisma.userPreference.upsert({
    where: { userId: user.id },
    update: { travelStyles: ['DEMO'], preferredTransport: ['WALK'] },
    create: {
      userId: user.id,
      travelStyles: ['DEMO'],
      preferredTransport: ['WALK'],
    },
  });

  const place = await prisma.place.upsert({
    where: { slug: 'ban-dao-son-tra' },
    update: { name: 'Son Tra Peninsula', status: 'ACTIVE', freshness: 'FRESH' },
    create: {
      source: 'MANUAL_IMPORT',
      externalId: 'demo-place-son-tra',
      slug: 'ban-dao-son-tra',
      name: 'Son Tra Peninsula',
      nameNormalized: 'son tra peninsula',
      category: 'NATURE',
      description: 'Demo catalog place for local release-candidate testing.',
      addressLine: 'Son Tra, Da Nang',
      city: 'Da Nang',
      lat: 16.1216,
      lng: 108.2822,
      ratingAvg: 4.8,
      ratingCount: 240,
      sourceFetchedAt: new Date(),
      freshness: 'FRESH',
      status: 'ACTIVE',
    },
  });

  await prisma.restaurant.upsert({
    where: { slug: 'nha-hang-bien-xanh' },
    update: { name: 'Bien Xanh Restaurant', status: 'ACTIVE', freshness: 'FRESH' },
    create: {
      source: 'MANUAL_IMPORT',
      externalId: 'demo-restaurant-001',
      slug: 'nha-hang-bien-xanh',
      name: 'Bien Xanh Restaurant',
      nameNormalized: 'bien xanh restaurant',
      cuisineTypes: ['SEAFOOD'],
      description: 'Demo restaurant for local release-candidate testing.',
      addressLine: 'Vo Nguyen Giap, Da Nang',
      city: 'Da Nang',
      lat: 16.0678,
      lng: 108.2444,
      ratingAvg: 4.1,
      ratingCount: 76,
      sourceFetchedAt: new Date(),
      freshness: 'FRESH',
      status: 'ACTIVE',
    },
  });

  const accommodation = await prisma.accommodation.upsert({
    where: { slug: 'son-tra-retreat' },
    update: {
      name: 'Son Tra Retreat Eco-Lodge',
      description:
        'Luu tru demo, chi de kham pha, chua dat duoc tren VivuGo. Khong co doi tac, inventory hay chinh sach dat phong duoc xac minh.',
      status: 'ACTIVE',
      source: 'VIVUGO',
      bookability: 'DISCOVERY_ONLY',
      freshness: 'FRESH',
      verificationStatus: 'UNVERIFIED',
      readinessPassedAt: null,
      partnerId: null,
      ratingAvg: null,
      reviewCount: 0,
      amenities: [],
      checkInTime: null,
      checkOutTime: null,
    },
    create: {
      slug: 'son-tra-retreat',
      name: 'Son Tra Retreat Eco-Lodge',
      nameNormalized: 'son tra retreat eco lodge',
      type: 'HOMESTAY',
      description:
        'Luu tru demo, chi de kham pha, chua dat duoc tren VivuGo. Khong co doi tac, inventory hay chinh sach dat phong duoc xac minh.',
      addressLine: 'Hoang Sa, Son Tra, Da Nang',
      city: 'Da Nang',
      lat: 16.1102,
      lng: 108.2631,
      source: 'VIVUGO',
      verificationStatus: 'UNVERIFIED',
      status: 'ACTIVE',
      bookability: 'DISCOVERY_ONLY',
      ratingAvg: null,
      reviewCount: 0,
      amenities: [],
      checkInTime: null,
      checkOutTime: null,
      freshness: 'FRESH',
      readinessPassedAt: null,
    },
  });

  // Son Tra Retreat is a non-partner discovery-only demo: remove any booking
  // evidence (room types, rates, inventory, policies) left by previous seeds.
  const demoRoomTypes = await prisma.roomType.findMany({
    where: { accommodationId: accommodation.id },
    select: { id: true },
  });
  const demoRoomTypeIds = demoRoomTypes.map((room) => room.id);
  if (demoRoomTypeIds.length > 0) {
    await prisma.roomRate.deleteMany({ where: { roomTypeId: { in: demoRoomTypeIds } } });
    await prisma.roomInventory.deleteMany({ where: { roomTypeId: { in: demoRoomTypeIds } } });
    await prisma.roomType.deleteMany({ where: { id: { in: demoRoomTypeIds } } });
  }
  await prisma.accommodationPolicy.deleteMany({ where: { accommodationId: accommodation.id } });

  // === Đà Nẵng ===
  await prisma.place.upsert({
    where: { slug: 'cho-con-da-nang' },
    update: { name: 'Chợ Cồn', status: 'ACTIVE', freshness: 'FRESH' },
    create: {
      source: 'MANUAL_IMPORT',
      externalId: 'demo-place-cho-con',
      slug: 'cho-con-da-nang',
      name: 'Chợ Cồn',
      nameNormalized: 'cho con da nang',
      category: 'MARKET',
      description: 'Khu chợ ẩm thực và mua sắm nổi tiếng ở trung tâm Đà Nẵng.',
      addressLine: '270 Ông Ích Khiêm, Hải Châu, Đà Nẵng',
      city: 'Da Nang',
      lat: 16.0714,
      lng: 108.2076,
      ratingAvg: null,
      ratingCount: null,
      sourceFetchedAt: new Date(),
      freshness: 'FRESH',
      status: 'ACTIVE',
    },
  });

  await prisma.place.upsert({
    where: { slug: 'cau-rong-da-nang' },
    update: { name: 'Cầu Rồng', status: 'ACTIVE', freshness: 'FRESH', lat: 16.0611042, lng: 108.2276926 },
    create: {
      source: 'MANUAL_IMPORT',
      externalId: 'demo-place-cau-rong',
      slug: 'cau-rong-da-nang',
      name: 'Cầu Rồng',
      nameNormalized: 'cau rong da nang',
      category: 'LANDMARK',
      description: 'Cầu Rồng - biểu tượng của Đà Nẵng, thắp sáng vào tối thứ 7 và Chủ nhật.',
      addressLine: 'Bắc Đầu Cầu Rồng, Hải Châu, Đà Nẵng',
      city: 'Da Nang',
      lat: 16.0611042,
      lng: 108.2276926,
      ratingAvg: 4.7,
      ratingCount: 1200,
      sourceFetchedAt: new Date(),
      freshness: 'FRESH',
      status: 'ACTIVE',
    },
  });

  await prisma.restaurant.upsert({
    where: { slug: 'quan-la-sen' },
    update: { name: 'Quán Lá Sen', status: 'ACTIVE', freshness: 'FRESH', lat: null, lng: null },
    create: {
      source: 'MANUAL_IMPORT',
      externalId: 'demo-restaurant-quan-la-sen',
      slug: 'quan-la-sen',
      name: 'Quán Lá Sen',
      nameNormalized: 'quan la sen',
      cuisineTypes: ['VIETNAMESE', 'SEAFOOD'],
      description: 'Quán ăn nổi tiếng với các món hải sản tươi sống và ốc nướng.',
      addressLine: 'Kiet 167 - 169 Vo Nguyen Giap, Da Nang',
      city: 'Da Nang',
      lat: null,
      lng: null,
      ratingAvg: 4.4,
      ratingCount: 450,
      sourceFetchedAt: new Date(),
      freshness: 'FRESH',
      status: 'ACTIVE',
    },
  });

  await prisma.accommodation.upsert({
    where: { slug: 'novotel-da-nang' },
    update: { name: 'Novotel Đà Nẵng Premier Han River', status: 'ACTIVE', freshness: 'FRESH', lat: 16.0774119, lng: 108.2236307 },
    create: {
      source: 'MANUAL_IMPORT',
      googlePlaceId: 'demo-accommodation-novotel',
      slug: 'novotel-da-nang',
      name: 'Novotel Đà Nẵng Premier Han River',
      nameNormalized: 'novotel da nang premier han river',
      type: 'HOTEL',
      description: 'Khách sạn 5 sao view sông Hàn, vị trí trung tâm Đà Nẵng.',
      addressLine: '36 Bach Dang, Hai Chau, Da Nang',
      city: 'Da Nang',
      lat: 16.0774119,
      lng: 108.2236307,
      freshness: 'FRESH',
      status: 'ACTIVE',
      bookability: 'DISCOVERY_ONLY',
      ratingAvg: 4.6,
      reviewCount: 890,
      amenities: ['wifi', 'pool', 'gym', 'restaurant'],
      checkInTime: '14:00',
      checkOutTime: '12:00',
    },
  });

  // === Hội An ===
  await prisma.place.upsert({
    where: { slug: 'pho-co-hoi-an' },
    update: { name: 'Phố cổ Hội An', status: 'ACTIVE', freshness: 'FRESH', lat: 15.8815525, lng: 108.3222536 },
    create: {
      source: 'MANUAL_IMPORT',
      externalId: 'demo-place-pho-co',
      slug: 'pho-co-hoi-an',
      name: 'Phố cổ Hội An',
      nameNormalized: 'pho co hoi an',
      category: 'HERITAGE',
      description: 'Khu phố cổ được UNESCO công nhận là di sản văn hóa thế giới.',
      addressLine: 'Hoi An Ancient Town, Quang Nam',
      city: 'Hoi An',
      lat: 15.8815525,
      lng: 108.3222536,
      ratingAvg: 4.9,
      ratingCount: 3500,
      sourceFetchedAt: new Date(),
      freshness: 'FRESH',
      status: 'ACTIVE',
    },
  });

  await prisma.restaurant.upsert({
    where: { slug: 'morning-glory' },
    update: { name: 'Morning Glory Restaurant', status: 'ACTIVE', freshness: 'FRESH', lat: 15.8766604, lng: 108.3276901 },
    create: {
      source: 'MANUAL_IMPORT',
      externalId: 'demo-restaurant-morning-glory',
      slug: 'morning-glory',
      name: 'Morning Glory Restaurant',
      nameNormalized: 'morning glory restaurant',
      cuisineTypes: ['VIETNAMESE', 'ASIAN'],
      description: 'Nhà hàng phục vụ các món ăn truyền thống Việt Nam với không gian đẹp.',
      addressLine: '106 Nguyen Thai Hoc, Hoi An',
      city: 'Hoi An',
      lat: 15.8766604,
      lng: 108.3276901,
      ratingAvg: 4.8,
      ratingCount: 1200,
      sourceFetchedAt: new Date(),
      freshness: 'FRESH',
      status: 'ACTIVE',
    },
  });

  await prisma.accommodation.upsert({
    where: { slug: 'anantara-hoi-an' },
    update: { name: 'Anantara Hoi An Resort', status: 'ACTIVE', freshness: 'FRESH', lat: 15.877222, lng: 108.336903 },
    create: {
      source: 'MANUAL_IMPORT',
      googlePlaceId: 'demo-accommodation-anantara',
      slug: 'anantara-hoi-an',
      name: 'Anantara Hoi An Resort',
      nameNormalized: 'anantara hoi an resort',
      type: 'RESORT',
      description: 'Resort sang trọng bên bờ sông Thu Bồn, gần phố cổ Hội An.',
      addressLine: '1 Pham Hong Thai, Hoi An',
      city: 'Hoi An',
      lat: 15.877222,
      lng: 108.336903,
      freshness: 'FRESH',
      status: 'ACTIVE',
      bookability: 'DISCOVERY_ONLY',
      ratingAvg: 4.7,
      reviewCount: 650,
      amenities: ['wifi', 'pool', 'spa', 'restaurant'],
      checkInTime: '14:00',
      checkOutTime: '12:00',
    },
  });

  // === Huế ===
  await prisma.place.upsert({
    where: { slug: 'dai-noi-hue' },
    update: { name: 'Đại Nội Huế', status: 'ACTIVE', freshness: 'FRESH' },
    create: {
      source: 'MANUAL_IMPORT',
      externalId: 'demo-place-dai-noi',
      slug: 'dai-noi-hue',
      name: 'Đại Nội Huế',
      nameNormalized: 'dai noi hue',
      category: 'HISTORICAL',
      description: 'Quần thể di tích cố đô Huế, trung tâm văn hóa - chính trị của triều Nguyễn.',
      addressLine: 'Dai Noi, Hue',
      city: 'Hue',
      lat: 16.4725,
      lng: 107.5870,
      ratingAvg: 4.8,
      ratingCount: 2800,
      sourceFetchedAt: new Date(),
      freshness: 'FRESH',
      status: 'ACTIVE',
    },
  });

  await prisma.restaurant.upsert({
    where: { slug: 'les-jardins-hue' },
    update: { name: 'Les Jardins de La Carambole', status: 'ACTIVE', freshness: 'FRESH', lat: null, lng: null },
    create: {
      source: 'MANUAL_IMPORT',
      externalId: 'demo-restaurant-les-jardins',
      slug: 'les-jardins-hue',
      name: 'Les Jardins de La Carambole',
      nameNormalized: 'les jardins de la carambole',
      cuisineTypes: ['FRENCH', 'VIETNAMESE'],
      description: 'Nhà hàng Pháp-Việt với không gian vườn tược, ẩm thực tinh tế.',
      addressLine: '57 Ben Nghe, Hue',
      city: 'Hue',
      lat: null,
      lng: null,
      ratingAvg: 4.6,
      ratingCount: 320,
      sourceFetchedAt: new Date(),
      freshness: 'FRESH',
      status: 'ACTIVE',
    },
  });

  await prisma.accommodation.upsert({
    where: { slug: 'la-siesta-hue' },
    update: { name: 'La Siesta Hue Hotel & Spa', status: 'ACTIVE', freshness: 'FRESH', lat: null, lng: null },
    create: {
      source: 'MANUAL_IMPORT',
      googlePlaceId: 'demo-accommodation-la-siesta',
      slug: 'la-siesta-hue',
      name: 'La Siesta Hue Hotel & Spa',
      nameNormalized: 'la siesta hue hotel spa',
      type: 'HOTEL',
      description: 'Khách sạn boutique với dịch vụ spa cao cấp, gần sông Hương.',
      addressLine: '12 Le Loi, Hue',
      city: 'Hue',
      lat: null,
      lng: null,
      freshness: 'FRESH',
      status: 'ACTIVE',
      bookability: 'DISCOVERY_ONLY',
      ratingAvg: 4.5,
      reviewCount: 410,
      amenities: ['wifi', 'spa', 'restaurant', 'bar'],
      checkInTime: '14:00',
      checkOutTime: '12:00',
    },
  });

  // This seed intentionally stops short of claiming direct booking readiness:
  // the accommodation must have a real partner and approved public media before
  // CatalogService exposes a booking CTA. No room types, rates, inventory, or
  // policies are created for this discovery-only demo (see cleanup above).
  await upsertReadinessCheck(accommodation.id, false, [
    'PARTNER_MISSING',
    'PUBLIC_APPROVED_MEDIA_MISSING',
  ]);

  // === Demo news articles (same content the web client used as fixtures) ===
  const demoNews = [
    {
      id: 9801,
      slug: 'da-nang-mua-he-2026',
      title: '10 Địa Điểm Không Thể Bỏ Qua Khi Đến Đà Nẵng Mùa Hè 2026',
      excerpt: 'Đà Nẵng không chỉ nổi tiếng với những bãi biển xanh cát trắng mà còn bởi những công trình kiến trúc kỳ vĩ bậc nhất thế giới.',
      content: `Đà Nẵng không chỉ nổi tiếng với những bãi biển xanh cát trắng mà còn bởi những công trình kiến trúc kỳ vĩ bậc nhất thế giới. Từ Cầu Vàng lơ lửng giữa mây ngàn tại Bà Nà Hills đến các hang động huyền bí tại Ngũ Hành Sơn, đây là danh sách 10 địa điểm du lịch Đà Nẵng tuyệt vời nhất mà bạn nhất định phải ghé thăm.

1. Cầu Vàng (Bà Nà Hills): Cây cầu đi bộ độc đáo được nâng đỡ bởi hai bàn tay khổng lồ, điểm check-in gây sốt toàn cầu.
2. Cầu Rồng Đà Nẵng: Chiêm ngưỡng màn phun lửa và phun nước mãn nhãn vào lúc 21h00 mỗi tối Thứ 7 và Chủ nhật.
3. Bãi biển Mỹ Khê: Tận hưởng làn nước mát lành và tham gia các hoạt động thể thao biển hấp dẫn như lướt ván, dù lượn.
4. Bán đảo Sơn Trà & Chùa Linh Ứng: Chiêm bái tượng Phật Bà Quan Âm cao 67m hướng ra biển Đông.
5. Danh thắng Ngũ Hành Sơn: Khám phá hệ thống hang động đá vôi kỳ thú và làng đá mỹ nghệ Non Nước truyền thống.`,
      image: 'https://images.unsplash.com/photo-1569154941061-e231b4725ef1?auto=format&fit=crop&w=800&q=80',
      category: 'Điểm đến',
      readTime: '5 phút đọc',
      isFeatured: true,
      authorName: 'Nguyễn Văn Hùng',
      viewCount: 1420,
      status: 'PUBLISHED',
      publishedAt: new Date('2026-05-10T08:00:00.000Z'),
    },
    {
      id: 9802,
      slug: 'am-thuc-cung-dinh-hue',
      title: 'Khám Phá Bản Sắc Ẩm Thực Cung Đình Huế Xưa Và Nay',
      excerpt: 'Ẩm thực cung đình Huế không chỉ là món ăn ngon, đó là cả một nghệ thuật tinh túy phản ánh chiều sâu văn hóa lịch sử triều đại Nguyễn.',
      content: `Ẩm thực cung đình Huế không chỉ là món ăn ngon, đó là cả một nghệ thuật tinh túy phản ánh chiều sâu văn hóa lịch sử triều đại Nguyễn. Từ những món ăn được bày biện công phu như nem công chả phượng đến các chén chè sen thanh mát, mỗi hương vị đều là sự giao thoa hoàn hảo giữa nguyên liệu tự nhiên và tài hoa người đầu bếp.

Tại đất cố đô, nghệ thuật ẩm thực được chia làm hai dòng chính: Ẩm thực cung đình quý tộc và Ẩm thực dân gian đậm đà. Thưởng thức một bữa tiệc cung đình trong tiếng nhã nhạc êm dịu sẽ đưa du khách trở về với không gian hoàng gia lộng lẫy một thời.`,
      image: 'https://images.unsplash.com/photo-1544077960-604201fe74bc?auto=format&fit=crop&w=800&q=80',
      category: 'Ẩm thực',
      readTime: '4 phút đọc',
      isFeatured: false,
      authorName: 'Trần Thị Lan',
      viewCount: 980,
      status: 'PUBLISHED',
      publishedAt: new Date('2026-05-12T09:30:00.000Z'),
    },
    {
      id: 9803,
      slug: 'hoi-an-tiet-kiem-tron-ven',
      title: 'Mẹo Nhỏ Để Có Chuyến Du Lịch Hội An Tiết Kiệm Và Trọn Vẹn',
      excerpt: 'Hội An luôn mang vẻ đẹp hoài cổ lãng mạn. Hãy cùng bỏ túi những kinh nghiệm du lịch tự túc tiết kiệm mà vẫn cực kỳ lý thú dưới đây.',
      content: `Hội An luôn mang vẻ đẹp hoài cổ lãng mạn. Hãy cùng bỏ túi những kinh nghiệm du lịch tự túc tiết kiệm mà vẫn cực kỳ lý thú dưới đây. Hướng dẫn chọn thời gian ghé thăm lý tưởng, cách thuê xe đạp khám phá ngõ nhỏ, thưởng thức bánh mì Phượng nổi tiếng mà không phải xếp hàng lâu.

Kinh nghiệm thuê phòng: Hãy chọn các homestay ven sông hoặc gần làng gốm Thanh Hà để vừa có mức giá mềm vừa được trải nghiệm cuộc sống thường nhật của người dân địa phương. Đừng quên thử nước mót thảo mộc trứ danh trên đường Trần Phú nhé!`,
      image: 'https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=800&q=80',
      category: 'Mẹo du lịch',
      readTime: '6 phút đọc',
      isFeatured: false,
      authorName: 'Lê Minh Triết',
      viewCount: 1850,
      status: 'PUBLISHED',
      publishedAt: new Date('2026-05-14T10:15:00.000Z'),
    },
    {
      id: 9804,
      slug: 'le-hoi-phao-hoa-diff-2026',
      title: 'Lễ Hội Pháo Hoa Quốc Tế Đà Nẵng DIFF 2026 Có Gì Hot?',
      excerpt: 'Sự kiện được mong chờ nhất mùa hè 2026 tại thành phố sông Hàn hứa hẹn đem đến những màn trình diễn ánh sáng đỉnh cao từ nhiều quốc gia.',
      content: `Sự kiện được mong chờ nhất mùa hè 2026 tại thành phố sông Hàn hứa hẹn đem đến những màn trình diễn ánh sáng đỉnh cao từ nhiều quốc gia. Lễ hội pháo hoa quốc tế DIFF chính thức quay trở lại hoành tráng hơn, hội tụ các đội bắn pháo hoa hàng đầu thế giới từ Ý, Pháp, Mỹ hứa hẹn thắp sáng bầu trời Đà Nẵng.`,
      image: 'https://images.unsplash.com/photo-1533105079780-92b9be482077?auto=format&fit=crop&w=800&q=80',
      category: 'Sự kiện',
      readTime: '4 phút đọc',
      isFeatured: false,
      authorName: 'Phạm Hồng Phước',
      viewCount: 2200,
      status: 'PUBLISHED',
      publishedAt: new Date('2026-05-15T14:20:00.000Z'),
    },
    {
      id: 9805,
      slug: 'rung-dua-bay-mau-thung',
      title: 'Trải Nghiệm Độc Đáo Đi Thuyền Thúng Tại Rừng Dừa Bảy Mẫu',
      excerpt: 'Đến Quảng Nam không thể bỏ lỡ hoạt động múa thúng xoay vòng đầy kịch tính và thú vị tại khu du lịch sinh thái nổi tiếng.',
      content: `Đến Quảng Nam không thể bỏ lỡ hoạt động múa thúng xoay vòng đầy kịch tính và thú vị tại khu du lịch sinh thái nổi tiếng. Du khách sẽ được hòa mình vào thiên nhiên sông nước mát lành, trải nghiệm quăng chài bắt cá và xem các nghệ nhân biểu diễn kỹ nghệ xoay thúng nước vô cùng ngoạn mục.`,
      image: 'https://images.unsplash.com/photo-1528127269322-539801943592?q=80&w=800',
      category: 'Điểm đến',
      readTime: '5 phút đọc',
      isFeatured: false,
      authorName: 'Hoàng Gia Bảo',
      viewCount: 0,
      status: 'PUBLISHED',
      publishedAt: new Date('2026-05-16T16:00:00.000Z'),
    },
  ];
  for (const article of demoNews) {
    await prisma.newsArticle.upsert({
      where: { id: article.id },
      update: {
        title: article.title,
        excerpt: article.excerpt,
        content: article.content,
        image: article.image,
        category: article.category,
        readTime: article.readTime,
        isFeatured: article.isFeatured,
        authorName: article.authorName,
        status: article.status,
      },
      create: article,
    });
  }

  console.log(
    JSON.stringify({
      status: 'ok',
      seeded: [
        'demo_user',
        'demo_user_role',
        'demo_user_preferences',
        'rbac_permissions',
        'demo_catalog',
        'demo_accommodation_discovery_only',
        'danang_places',
        'cho_con_da_nang',
        'danang_restaurants',
        'danang_accommodations',
        'hoian_places',
        'hoian_restaurants',
        'hoian_accommodations',
        'hue_places',
        'hue_restaurants',
        'hue_accommodations',
        'demo_news',
      ],
    })
  );
} finally {
  await prisma.$disconnect();
}
