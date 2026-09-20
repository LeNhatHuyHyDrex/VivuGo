import type { Request, Response } from 'express';
import { RateLimitMiddleware } from './rate-limit.middleware';

describe('RateLimitMiddleware', () => {
  const request = (ip: string, path = '/v1/test'): Request =>
    ({
      ip,
      path,
      socket: { remoteAddress: ip },
    }) as Request;

  const response = () => {
    const headers = new Map<string, number>();
    const response = {
      headers,
      setHeader(name: string, value: number) {
        headers.set(name, value);
      },
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    return response as unknown as Response & { headers: Map<string, number> };
  };

  it('allows requests and exposes rate-limit headers', () => {
    const middleware = new RateLimitMiddleware();
    const res = response();
    const next = jest.fn();

    middleware.use(request('10.0.0.1'), res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.headers.get('X-RateLimit-Limit')).toBe(120);
    expect(res.headers.get('X-RateLimit-Remaining')).toBe(119);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('limits the 121st request from one IP', () => {
    const middleware = new RateLimitMiddleware();
    const next = jest.fn();
    let limitedResponse: Response | undefined;

    for (let index = 0; index < 121; index += 1) {
      limitedResponse = response();
      middleware.use(request('10.0.0.2'), limitedResponse, next);
    }

    expect(next).toHaveBeenCalledTimes(120);
    expect(limitedResponse?.status).toHaveBeenCalledWith(429);
    expect(limitedResponse?.json).toHaveBeenCalledWith({
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Try again later.',
      },
    });
  });

  it('skips health probes without rate-limit headers', () => {
    const middleware = new RateLimitMiddleware();
    const res = response();
    const next = jest.fn();

    middleware.use(request('10.0.0.5', '/health/live'), res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.headers.size).toBe(0);
  });

  it('keeps separate buckets for separate IPs', () => {
    const middleware = new RateLimitMiddleware();
    const next = jest.fn();

    for (let index = 0; index < 120; index += 1) {
      middleware.use(request('10.0.0.3'), response(), next);
    }
    const separateIpResponse = response();
    middleware.use(request('10.0.0.4'), separateIpResponse, next);

    expect(next).toHaveBeenCalledTimes(121);
    expect(separateIpResponse.headers.get('X-RateLimit-Remaining')).toBe(119);
  });
});
