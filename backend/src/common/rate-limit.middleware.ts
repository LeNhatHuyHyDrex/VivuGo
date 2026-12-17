import { Injectable, NestMiddleware } from '@nestjs/common';
import type { Request, Response, NextFunction } from 'express';

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

/**
 * Dependency-free guard for the demo deployment.
 * Replace the Map with a shared store before running multiple API replicas.
 */
@Injectable()
export class RateLimitMiddleware implements NestMiddleware {
  private readonly buckets = new Map<string, RateLimitBucket>();
  private readonly windowMs =
    this.readPositiveInt(process.env.RATE_LIMIT_WINDOW_MS, 0) ||
    this.readPositiveInt(process.env.RATE_LIMIT_TTL_SECONDS, 60) * 1000;
  // Generous on purpose: a whole classroom on one Wi-Fi shares an address.
  private readonly maxRequests = this.readPositiveInt(process.env.RATE_LIMIT_MAX_REQUESTS, 600);
  /** Tighter for the two routes that spend money on a language model. */
  private readonly maxAiRequests = this.readPositiveInt(process.env.RATE_LIMIT_AI_MAX_REQUESTS, 30);
  private readonly cleanupEvery = this.readPositiveInt(process.env.RATE_LIMIT_CLEANUP_EVERY, 100);
  private requestCount = 0;

  use(request: Request, response: Response, next: NextFunction): void {
    // Liveness/readiness probes must remain available to orchestration and load balancers.
    if (request.path === '/health/live' || request.path === '/health/ready') {
      next();
      return;
    }

    const now = Date.now();
    this.requestCount += 1;
    if (this.requestCount % this.cleanupEvery === 0) this.removeExpiredBuckets(now);

    const ai = /^\/v1\/ai\/(chat|planner\/generate)/.test(request.originalUrl ?? '');
    const limit = ai ? this.maxAiRequests : this.maxRequests;
    const key = `${ai ? 'ai:' : ''}${request.ip || request.socket.remoteAddress || 'unknown'}`;
    const existing = this.buckets.get(key);
    const bucket =
      !existing || existing.resetAt <= now
        ? { count: 0, resetAt: now + this.windowMs }
        : existing;

    bucket.count += 1;
    this.buckets.set(key, bucket);

    response.setHeader('X-RateLimit-Limit', limit);
    response.setHeader('X-RateLimit-Remaining', Math.max(0, limit - bucket.count));
    response.setHeader('X-RateLimit-Reset', Math.ceil(bucket.resetAt / 1000));

    if (bucket.count > limit) {
      response.setHeader('Retry-After', Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)));
      response.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests. Try again later.',
        },
      });
      return;
    }

    next();
  }

  private removeExpiredBuckets(now: number): void {
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
  }

  private readPositiveInt(value: string | undefined, fallback: number): number {
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
  }
}
