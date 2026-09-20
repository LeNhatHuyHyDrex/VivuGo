import { HttpException, HttpStatus } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [HealthService],
    }).compile();
    controller = module.get(HealthController);
  });

  it('returns a live status', () => {
    expect(controller.live()).toEqual(
      expect.objectContaining({ status: 'ok', service: 'vivugo-backend' })
    );
  });

  it('does not claim readiness before database wiring exists', () => {
    // The controller throws HttpException(503) when DB is not yet wired.
    expect(() => controller.ready()).toThrow(HttpException);
    try {
      controller.ready();
      fail('Expected HttpException to be thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(HttpException);
      expect((e as HttpException).getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
      const payload = (e as HttpException).getResponse() as Record<string, unknown>;
      expect(payload).toEqual(
        expect.objectContaining({
          status: 'degraded',
          checks: expect.objectContaining({ database: 'not_configured' }),
        })
      );
    }
  });
});
