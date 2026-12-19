import type { Job } from 'bullmq';

import { logger } from '../lib/logger.js';
import { getQueue } from './queues.js';

/** Jobs that failed every attempt, from all queues. No worker reads it: see `npm run jobs:dead`. */
export const DEAD_LETTER_QUEUE = 'dead-letter';

export interface DeadLetter {
  queue: string;
  jobId: string;
  data: unknown;
  error: string;
  attempts: number;
  failedAt: string;
}

const BATCH = 100;

/** BullMQ's own ids, as scheduled jobs have, contain ":", which it refuses in ours. */
const customId = (id: string) => id.replaceAll(':', '.');

async function moveJob(queue: string, job: Job): Promise<void> {
  const jobId = job.id ?? '';
  const failedAt = job.finishedOn ?? job.timestamp;
  const letter: DeadLetter = {
    queue,
    jobId,
    data: job.data,
    error: job.failedReason,
    attempts: job.attemptsMade,
    failedAt: new Date(failedAt).toISOString(),
  };
  // Added before it's removed, so a crash in between can't lose it. The id names this failure, so
  // moving it again then changes nothing.
  await getQueue(DEAD_LETTER_QUEUE).add(queue, letter, {
    jobId: customId(`${queue}.${jobId}.${failedAt}`),
  });
  // Also frees the job's id, so the same work can be queued again.
  await job.remove();
  logger.error({ ...letter }, 'Job failed every attempt; moved to the dead-letter list');
}

/**
 * Moves every job of `queue` that has run out of attempts to the dead-letter list. The worker calls
 * it when it starts and after each failure, so a job it couldn't move is picked up next time.
 */
export async function moveFailedJobs(queue: string): Promise<number> {
  let moved = 0;
  for (;;) {
    const failed = await getQueue(queue).getFailed(0, BATCH - 1);
    for (const job of failed) await moveJob(queue, job);
    moved += failed.length;
    if (failed.length < BATCH) return moved;
  }
}

/** The dead-letter list, oldest first. */
export async function listDeadLetters(limit = BATCH): Promise<DeadLetter[]> {
  const jobs = await getQueue(DEAD_LETTER_QUEUE).getWaiting(0, limit - 1);
  return jobs.map((job) => job.data as DeadLetter);
}

/** Puts every dead job back in its queue with fresh attempts. Returns how many. */
export async function retryDeadLetters(): Promise<number> {
  let retried = 0;
  for (;;) {
    const jobs = await getQueue(DEAD_LETTER_QUEUE).getWaiting(0, BATCH - 1);
    for (const job of jobs) {
      const { queue, jobId, data } = job.data as DeadLetter;
      await getQueue(queue).add(queue, data, { jobId: customId(jobId) });
      await job.remove();
    }
    retried += jobs.length;
    if (jobs.length < BATCH) return retried;
  }
}
