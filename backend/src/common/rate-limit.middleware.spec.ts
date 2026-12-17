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
    expect(res.headers.get('X-RateLimit-Limit')).toBe(600);
    expect(res.headers.get('X-RateLimit-Remaining')).toBe(599);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('limits the 601st request from one IP', () => {
    const middleware = new RateLimitMiddleware();
    const next = jest.fn();
    let limitedResponse: Response | undefined;

    for (let index = 0; index < 601; index += 1) {
      limitedResponse = response();
      middleware.use(request('10.0.0.2'), limitedResponse, next);
    }

    expect(next).toHaveBeenCalledTimes(600);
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

    for (let index = 0; index < 600; index += 1) {
      middleware.use(request('10.0.0.3'), response(), next);
    }
    const separateIpResponse = response();
    middleware.use(request('10.0.0.4'), separateIpResponse, next);

    expect(next).toHaveBeenCalledTimes(601);
    expect(separateIpResponse.headers.get('X-RateLimit-Remaining')).toBe(599);
  });

  it('gives the model routes their own tighter limit', () => {
    const middleware = new RateLimitMiddleware();
    const next = jest.fn();
    const ai = () => ({ ...request('10.0.0.6'), originalUrl: '/v1/ai/chat' }) as Request;
    let last = response();

    for (let index = 0; index < 31; index += 1) {
      last = response();
      middleware.use(ai(), last, next);
    }
    const page = response();
    middleware.use(request('10.0.0.6'), page, next);

    expect(last.status).toHaveBeenCalledWith(429);
    expect(page.status).not.toHaveBeenCalled();
  });
});
