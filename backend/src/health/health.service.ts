import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

export interface ReadinessResult {
  status: 'ok' | 'degraded';
  checks: {
    config: 'ok';
    database: 'ok' | 'error';
  };
  timestamp: string;
}

@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  live() {
    return {
      status: 'ok' as const,
      service: 'vivugo-backend',
      timestamp: new Date().toISOString(),
    };
  }

  async ready(): Promise<ReadinessResult> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return {
        status: 'ok',
        checks: { config: 'ok', database: 'ok' },
        timestamp: new Date().toISOString(),
      };
    } catch {
      return {
        status: 'degraded',
        checks: { config: 'ok', database: 'error' },
        timestamp: new Date().toISOString(),
      };
    }
    /*
    // Database probe is intentionally isolated until Prisma is wired in Phiên 11.
    // Do not claim database health before an actual query succeeds.
    return {
      status: 'degraded',
      checks: { config: 'ok', database: 'not_configured' },
      timestamp: new Date().toISOString(),
    }*/
  }
}
