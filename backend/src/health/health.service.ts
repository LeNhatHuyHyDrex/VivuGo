import { Injectable } from '@nestjs/common';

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

  ready(): ReadinessResult {
    // Database probe is intentionally isolated until Prisma is wired in Phiên 11.
    // Do not claim database health before an actual query succeeds.
    return {
      status: 'degraded',
      checks: { config: 'ok', database: 'not_configured' },
      timestamp: new Date().toISOString(),
    };
  }
}
