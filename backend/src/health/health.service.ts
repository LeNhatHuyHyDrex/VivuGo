import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

export interface ReadinessResult {
  status: 'ok' | 'degraded';
  checks: { config: 'ok'; database: 'ok' | 'error' };
  timestamp: string;
}

@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  live() {
    return { status: 'ok' as const, service: 'vivugo-backend', timestamp: new Date().toISOString() };
  }

  async ready(): Promise<ReadinessResult> {
    const database = await this.prisma.probe();
    return { status: database === 'ok' ? 'ok' : 'degraded', checks: { config: 'ok', database }, timestamp: new Date().toISOString() };
  }
}
