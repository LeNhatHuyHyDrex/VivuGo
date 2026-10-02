import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    // Startup remains independent from database availability; readiness probes it.
  }

  async probe(timeoutMs = 2_000): Promise<'ok' | 'error'> {
    try {
      await Promise.race([this.$queryRaw`SELECT 1`, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('database probe timeout')), timeoutMs))]);
      return 'ok';
    } catch {
      return 'error';
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
