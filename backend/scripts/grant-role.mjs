#!/usr/bin/env node

import { PrismaClient } from '@prisma/client';

const [, , rawEmail, rawRole, ...businessNameParts] = process.argv;
const email = rawEmail?.trim().toLowerCase();
const role = rawRole?.trim().toUpperCase();

if (!email || !email.includes('@') || !['ADMIN', 'PARTNER'].includes(role)) {
  console.error('Usage: npm run role:grant -- <email> <ADMIN|PARTNER> [business name]');
  process.exit(2);
}

const prisma = new PrismaClient();

try {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.error('User not found. Sign in to VivuGo once before granting a portal role.');
    process.exitCode = 3;
  } else {
    await prisma.$transaction(async (tx) => {
      await tx.userRoleAssignment.upsert({
        where: { userId_role: { userId: user.id, role } },
        update: {},
        create: { userId: user.id, role },
      });
      await tx.user.update({
        where: { id: user.id },
        data: { primaryRole: role },
      });

      if (role === 'PARTNER') {
        const businessName =
          businessNameParts.join(' ').trim() || user.displayName || 'VivuGo Local Partner';
        await tx.partnerProfile.upsert({
          where: { userId: user.id },
          update: { businessName, contactEmail: user.email, status: 'ACTIVE' },
          create: {
            userId: user.id,
            businessName,
            contactEmail: user.email,
            status: 'ACTIVE',
            verifiedAt: new Date(),
          },
        });
      }
    });

    console.log(`Role ${role} granted successfully.`);
  }
} finally {
  await prisma.$disconnect();
}
