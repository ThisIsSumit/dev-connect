import { Redis } from 'ioredis';

import { env } from './env.js';
import { logger } from './logger.js';

/**
 * Shared Redis connection. It connects when the server starts (see index.ts) and reconnects on
 * its own. Commands fail fast while it's down instead of queueing, so callers such as the health
 * check get an answer straight away.
 */
export const redis = new Redis(env.REDIS_URL, {
  lazyConnect: true,
  enableOfflineQueue: false,
  maxRetriesPerRequest: 1,
});

// Log losing and regaining the connection once each, not on every reconnect attempt.
let connected = false;
let closing = false;

redis.on('ready', () => {
  logger.info('redis connected');
  connected = true;
});
redis.on('close', () => {
  if (connected && !closing) logger.warn('redis connection lost; reconnecting in the background');
  connected = false;
});
redis.on('error', (err) => {
  // ioredis needs a listener or it throws. Connection problems are reported above.
  logger.trace({ err }, 'redis error');
});

/** Close the connection on shutdown without reporting it as an outage. */
export async function closeRedis(): Promise<void> {
  closing = true;
  await redis.quit();
}
