#!/usr/bin/env node

import { PrismaClient } from '@prisma/client';

if (process.env.SEED_DEMO !== 'true') {
  console.error('Refusing to seed. Set SEED_DEMO=true explicitly.');
  process.exit(2);
}

const prisma = new PrismaClient();

try {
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

  console.log(
    JSON.stringify({
      status: 'ok',
      seeded: ['demo_user', 'demo_user_role', 'demo_user_preferences'],
    })
  );
} finally {
  await prisma.$disconnect();
}
