import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    // Connection is intentionally not probed during Phiên 10 bootstrap.
    // Session 11 adds schema/migrations and enables the readiness DB query.
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
