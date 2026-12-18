import type { Request, RequestHandler } from 'express';

import { AppError } from '../lib/errors.js';
import { redis } from '../lib/redis.js';

export interface RateLimitOptions {
  /** Names the limit in Redis keys and logs, e.g. `posts`. */
  name: string;
  /** Requests allowed per window. */
  limit: number;
  windowSeconds: number;
  /** Who is being limited, e.g. the profile id. Runs after auth. */
  key: (req: Request) => string;
}

/**
 * Sliding window: one sorted-set entry per allowed request, scored by time. Old entries are
 * trimmed, and a request is let through only while fewer than `limit` remain. Returns the count
 * after this request (or -1 when refused) and the ms until the oldest entry leaves the window.
 */
const SLIDING_WINDOW = `
local key, now, window, limit, member = KEYS[1], tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3]), ARGV[4]
redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
local count = redis.call('ZCARD', key)
local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
local resetIn = window
if oldest[2] then resetIn = tonumber(oldest[2]) + window - now end
if count >= limit then return { -1, resetIn } end
redis.call('ZADD', key, now, member)
redis.call('PEXPIRE', key, window)
if count == 0 then resetIn = window end
return { count + 1, resetIn }
`;

let sequence = 0;

/**
 * Limits how often one caller may hit a route: 429 RATE_LIMITED with Retry-After once the window
 * is full. Sends RateLimit-Limit / -Remaining / -Reset either way.
 *
 * If Redis is down the request goes through (and is logged): a missing limit for a few minutes
 * beats refusing every post.
 */
export function rateLimit({ name, limit, windowSeconds, key }: RateLimitOptions): RequestHandler {
  const windowMs = windowSeconds * 1000;
  return async (req, res, next) => {
    const now = Date.now();
    let result: [number, number];
    try {
      result = (await redis.eval(
        SLIDING_WINDOW,
        1,
        `ratelimit:${name}:${key(req)}`,
        now,
        windowMs,
        limit,
        `${now}-${process.pid}-${(sequence += 1)}`,
      )) as [number, number];
    } catch (err) {
      req.log.warn({ err, limit: name }, 'rate limit skipped: Redis unavailable');
      return next();
    }

    const [count, resetInMs] = result;
    const resetSeconds = Math.max(1, Math.ceil(resetInMs / 1000));
    res.set({
      'RateLimit-Limit': String(limit),
      'RateLimit-Remaining': String(count < 0 ? 0 : limit - count),
      'RateLimit-Reset': String(resetSeconds),
    });
    if (count < 0) {
      res.set('Retry-After', String(resetSeconds));
      throw new AppError(
        429,
        'RATE_LIMITED',
        `Too many requests. Try again in ${resetSeconds} second${resetSeconds === 1 ? '' : 's'}.`,
      );
    }
    next();
  };
}
