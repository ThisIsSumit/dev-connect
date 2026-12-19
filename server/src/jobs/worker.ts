import { type Job, Worker } from 'bullmq';
import { Redis } from 'ioredis';

import { pool } from '../db/client.js';
import { env } from '../lib/env.js';
import { logger } from '../lib/logger.js';
import { closeRedis, redis } from '../lib/redis.js';
import { moveFailedJobs } from './dead-letter.js';
import { processors } from './processors.js';
import {
  closeQueues,
  type JobPayloads,
  QUEUE_NAMES,
  QUEUE_PREFIX,
  type QueueName,
  scheduleJobMatches,
} from './queues.js';

// The background worker, a process of its own: `npm run worker`. The API only adds jobs
// (queues.ts). Run as many workers as needed; each job goes to one of them.

/** Longer than the slowest job: a Cloudinary call gives up after 10 seconds. */
const SHUTDOWN_TIMEOUT_MS = 20_000;

await redis.connect().catch((err: unknown) => {
  logger.warn({ err }, 'redis unavailable at startup; retrying in the background');
});

// Workers wait on Redis for their next job, so unlike `redis` this one must keep trying forever.
const connection = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
connection.on('error', (err) => logger.trace({ err }, 'worker redis error'));

/** One move at a time per queue; a failure meanwhile is picked up by the next one in line. */
const moving = new Map<QueueName, Promise<unknown>>();
function moveFailed(name: QueueName): void {
  const next = (moving.get(name) ?? Promise.resolve())
    .then(() => moveFailedJobs(name))
    .catch((err: unknown) => {
      logger.error({ err, queue: name }, 'Could not move failed jobs to the dead-letter list');
    });
  moving.set(name, next);
}

function startWorker<N extends QueueName>(name: N): Worker {
  const { concurrency, run } = processors[name];
  const worker = new Worker(name, (job: Job<JobPayloads[N]>) => run(job.data), {
    connection,
    prefix: QUEUE_PREFIX,
    concurrency,
  });
  worker.on('completed', (job) => {
    logger.debug({ queue: name, jobId: job.id }, 'job done');
  });
  worker.on('failed', (job, err) => {
    const attempt = `${job?.attemptsMade ?? '?'}/${job?.opts.attempts ?? '?'}`;
    logger.warn({ err, queue: name, jobId: job?.id, attempt }, 'job failed');
    moveFailed(name);
  });
  worker.on('error', (err) => logger.trace({ err, queue: name }, 'worker error'));
  // Anything a previous worker left behind.
  moveFailed(name);
  return worker;
}

const workers = QUEUE_NAMES.map((name) => startWorker(name));
logger.info({ queues: QUEUE_NAMES }, `worker started (${env.NODE_ENV})`);

await scheduleJobMatches().catch((err: unknown) => {
  // Redis keeps the schedule, so this only matters on the very first start.
  logger.error({ err }, 'Could not schedule job matches');
});

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'shutting down');
  // A job cut off here is run again by another worker, or by this one after a restart.
  setTimeout(() => {
    logger.error('shutdown timed out; exiting');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();

  // Stop taking jobs and let the running ones finish.
  await Promise.allSettled(workers.map((worker) => worker.close()));
  await Promise.allSettled(moving.values());
  await closeQueues();
  await Promise.allSettled([pool.end(), closeRedis(), connection.quit()]);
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
