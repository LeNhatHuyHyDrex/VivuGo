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
      ],
    })
  );
} finally {
  await prisma.$disconnect();
}
