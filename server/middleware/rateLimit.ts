import type { Request, Response, NextFunction } from 'express';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
let failedLoginCount24h = 0;

export function recordFailedLogin(): void {
  failedLoginCount24h += 1;
}

export function getFailedLoginCount(): number {
  return failedLoginCount24h;
}

export function resetFailedLoginCount(): void {
  failedLoginCount24h = 0;
}

export function createRateLimiter(options: { windowMs: number; maxRequests: number; keyPrefix: string }) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix}:${ip}`;
    const now = Date.now();
    const existing = buckets.get(key);

    if (!existing || now > existing.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (existing.count >= options.maxRequests) {
      const retryAfterSec = Math.ceil((existing.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `Quá nhiều yêu cầu. Vui lòng thử lại sau ${retryAfterSec} giây.`,
      });
      return;
    }

    existing.count += 1;
    next();
  };
}
