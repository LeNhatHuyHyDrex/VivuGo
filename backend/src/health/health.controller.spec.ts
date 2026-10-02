import { HttpException, HttpStatus } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';
import { PrismaService } from '../database/prisma.service';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [HealthService, { provide: PrismaService, useValue: { probe: jest.fn().mockResolvedValue('error') } }],
    }).compile();
    controller = module.get(HealthController);
  });

  it('returns a live status', () => {
    expect(controller.live()).toEqual(expect.objectContaining({ status: 'ok', service: 'vivugo-backend' }));
  });

  it('returns unavailable when database probe fails', async () => {
    await expect(controller.ready()).rejects.toMatchObject({
      response: expect.objectContaining({ status: 'degraded', checks: { config: 'ok', database: 'error' } }),
      status: HttpStatus.SERVICE_UNAVAILABLE,
    } satisfies Partial<HttpException>);
  });
});
