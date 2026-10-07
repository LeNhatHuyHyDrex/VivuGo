#!/usr/bin/env node

import { PrismaClient } from '@prisma/client';

if (process.env.SEED_DEMO !== 'true') {
  console.error('Refusing to seed. Set SEED_DEMO=true explicitly.');
  process.exit(2);
}

const prisma = new PrismaClient();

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
      status: 'ACTIVE',
      bookability: 'VIVUGO_BOOKABLE',
      freshness: 'FRESH',
    },
    create: {
      slug: 'son-tra-retreat',
      name: 'Son Tra Retreat Eco-Lodge',
      nameNormalized: 'son tra retreat eco lodge',
      type: 'HOMESTAY',
      description: 'Demo accommodation with local inventory for release-candidate testing.',
      addressLine: 'Hoang Sa, Son Tra, Da Nang',
      city: 'Da Nang',
      lat: 16.1102,
      lng: 108.2631,
      source: 'VIVUGO',
      verificationStatus: 'VERIFIED',
      status: 'ACTIVE',
      bookability: 'VIVUGO_BOOKABLE',
      ratingAvg: 4.5,
      reviewCount: 128,
      amenities: ['wifi', 'pool', 'breakfast'],
      checkInTime: '14:00',
      checkOutTime: '12:00',
      freshness: 'FRESH',
    },
  });

  // === Đà Nẵng ===
  await prisma.place.upsert({
    where: { slug: 'cau-rong-da-nang' },
    update: { name: 'Cầu Rồng', status: 'ACTIVE', freshness: 'FRESH' },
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
      lat: 16.0678,
      lng: 108.2208,
      ratingAvg: 4.7,
      ratingCount: 1200,
      sourceFetchedAt: new Date(),
      freshness: 'FRESH',
      status: 'ACTIVE',
    },
  });

  await prisma.restaurant.upsert({
    where: { slug: 'quan-la-sen' },
    update: { name: 'Quán Lá Sen', status: 'ACTIVE', freshness: 'FRESH' },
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
      lat: 16.0678,
      lng: 108.2208,
      ratingAvg: 4.4,
      ratingCount: 450,
      sourceFetchedAt: new Date(),
      freshness: 'FRESH',
      status: 'ACTIVE',
    },
  });

  await prisma.accommodation.upsert({
    where: { slug: 'novotel-da-nang' },
    update: { name: 'Novotel Đà Nẵng Premier Han River', status: 'ACTIVE', freshness: 'FRESH' },
    create: {
      source: 'MANUAL_IMPORT',
      externalId: 'demo-accommodation-novotel',
      slug: 'novotel-da-nang',
      name: 'Novotel Đà Nẵng Premier Han River',
      nameNormalized: 'novotel da nang premier han river',
      type: 'HOTEL',
      description: 'Khách sạn 5 sao view sông Hàn, vị trí trung tâm Đà Nẵng.',
      addressLine: '36 Bach Dang, Hai Chau, Da Nang',
      city: 'Da Nang',
      lat: 16.0678,
      lng: 108.2208,
      sourceFetchedAt: new Date(),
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
    update: { name: 'Phố cổ Hội An', status: 'ACTIVE', freshness: 'FRESH' },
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
      lat: 15.8794,
      lng: 108.3348,
      ratingAvg: 4.9,
      ratingCount: 3500,
      sourceFetchedAt: new Date(),
      freshness: 'FRESH',
      status: 'ACTIVE',
    },
  });

  await prisma.restaurant.upsert({
    where: { slug: 'morning-glory' },
    update: { name: 'Morning Glory Restaurant', status: 'ACTIVE', freshness: 'FRESH' },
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
      lat: 15.8794,
      lng: 108.3348,
      ratingAvg: 4.8,
      ratingCount: 1200,
      sourceFetchedAt: new Date(),
      freshness: 'FRESH',
      status: 'ACTIVE',
    },
  });

  await prisma.accommodation.upsert({
    where: { slug: 'anantara-hoi-an' },
    update: { name: 'Anantara Hoi An Resort', status: 'ACTIVE', freshness: 'FRESH' },
    create: {
      source: 'MANUAL_IMPORT',
      externalId: 'demo-accommodation-anantara',
      slug: 'anantara-hoi-an',
      name: 'Anantara Hoi An Resort',
      nameNormalized: 'anantara hoi an resort',
      type: 'RESORT',
      description: 'Resort sang trọng bên bờ sông Thu Bồn, gần phố cổ Hội An.',
      addressLine: '1 Pham Hong Thai, Hoi An',
      city: 'Hoi An',
      lat: 15.8794,
      lng: 108.3348,
      sourceFetchedAt: new Date(),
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
    update: { name: 'Les Jardins de La Carambole', status: 'ACTIVE', freshness: 'FRESH' },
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
      lat: 16.4725,
      lng: 107.5870,
      ratingAvg: 4.6,
      ratingCount: 320,
      sourceFetchedAt: new Date(),
      freshness: 'FRESH',
      status: 'ACTIVE',
    },
  });

  await prisma.accommodation.upsert({
    where: { slug: 'la-siesta-hue' },
    update: { name: 'La Siesta Hue Hotel & Spa', status: 'ACTIVE', freshness: 'FRESH' },
    create: {
      source: 'MANUAL_IMPORT',
      externalId: 'demo-accommodation-la-siesta',
      slug: 'la-siesta-hue',
      name: 'La Siesta Hue Hotel & Spa',
      nameNormalized: 'la siesta hue hotel spa',
      type: 'BOUTIQUE_HOTEL',
      description: 'Khách sạn boutique với dịch vụ spa cao cấp, gần sông Hương.',
      addressLine: '12 Le Loi, Hue',
      city: 'Hue',
      lat: 16.4725,
      lng: 107.5870,
      sourceFetchedAt: new Date(),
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

  await prisma.roomType.upsert({
    where: { id: '11111111-1111-4111-8111-111111111111' },
    update: { name: 'Garden Room', status: 'ACTIVE', totalUnits: 4 },
    create: {
      id: '11111111-1111-4111-8111-111111111111',
      accommodationId: accommodation.id,
      name: 'Garden Room',
      description: 'Demo room for local availability and booking checks.',
      maxOccupancy: 2,
      maxAdults: 2,
      basePriceMinor: 1200000n,
      currency: 'VND',
      amenities: ['wifi', 'breakfast'],
      totalUnits: 4,
      status: 'ACTIVE',
    },
  });

  console.log(
    JSON.stringify({
      status: 'ok',
      seeded: [
        'demo_user',
        'demo_user_role',
        'demo_user_preferences',
        'rbac_permissions',
        'demo_catalog',
        'demo_room_type',
        'danang_places',
        'danang_restaurants',
        'danang_accommodations',
        'hoian_places',
        'hoian_restaurants',
        'hoian_accommodations',
        'hue_places',
        'hue_restaurants',
        'hue_accommodations',
      ],
    })
  );
} finally {
  await prisma.$disconnect();
}
