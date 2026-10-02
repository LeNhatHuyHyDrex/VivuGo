import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

export interface ReadinessResult {
  status: 'ok' | 'degraded';
  checks: {
    config: 'ok';
    database: 'not_configured' | 'ok' | 'error';
  };
  timestamp: string;
}

@Injectable()
export class HealthService {
  live() {
    return {
      status: 'ok' as const,
      service: 'vivugo-backend',
      timestamp: new Date().toISOString(),
    };
  }

  constructor(private readonly prisma: PrismaService) {}

  async ready(): Promise<ReadinessResult> {
    let database: ReadinessResult['checks']['database'] = 'error';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      database = 'ok';
    } catch {
      database = 'error';
    }
    return {
      status: database === 'ok' ? 'ok' : 'degraded',
      checks: { config: 'ok', database },
      timestamp: new Date().toISOString(),
    };
  }
}
