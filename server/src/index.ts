import { createApp } from './app.js';
import { pool } from './db/client.js';
import { closeQueues } from './jobs/queues.js';
import { env } from './lib/env.js';
import { logger } from './lib/logger.js';
import { closeRedis, redis } from './lib/redis.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

// Don't refuse to start without Redis: it reconnects in the background and /health reports it.
await redis.connect().catch((err: unknown) => {
  logger.warn({ err }, 'redis unavailable at startup; retrying in the background');
});

const server = createApp().listen(env.PORT, (err) => {
  if (err) {
    logger.fatal({ err }, `could not listen on port ${env.PORT}`);
    process.exit(1);
  }
  logger.info(`API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'shutting down');
  // If something hangs, exit anyway rather than ignore the signal.
  setTimeout(() => {
    logger.error('shutdown timed out; exiting');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();

  // Stop accepting connections and let in-flight requests finish.
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
    server.closeIdleConnections();
  });
  await closeQueues();
  await Promise.allSettled([pool.end(), closeRedis()]);
  logger.info('shutdown complete');
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'unhandled promise rejection');
});
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'uncaught exception');
  process.exit(1);
});
