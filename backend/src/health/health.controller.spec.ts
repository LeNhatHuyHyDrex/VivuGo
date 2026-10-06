import { HttpStatus } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        HealthService,
        {
          provide: PrismaService,
          useValue: { $queryRaw: jest.fn().mockResolvedValue([{ result: 1 }]) },
        },
      ],
    }).compile();
    controller = module.get(HealthController);
  });

  it('returns a live status', () => {
    expect(controller.live()).toEqual(
      expect.objectContaining({ status: 'ok', service: 'vivugo-backend' })
    );
  });

  it('reports readiness after a successful database probe', async () => {
    await expect(controller.ready()).resolves.toEqual(
      expect.objectContaining({
        status: 'ok',
        checks: expect.objectContaining({ database: 'ok' }),
      })
    );
  });

  it('returns 503 when the database probe fails', async () => {
    const module = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        HealthService,
        {
          provide: PrismaService,
          useValue: { $queryRaw: jest.fn().mockRejectedValue(new Error('database unavailable')) },
        },
      ],
    }).compile();

    await expect(module.get(HealthController).ready()).rejects.toMatchObject({
      status: HttpStatus.SERVICE_UNAVAILABLE,
    });
  });
});
