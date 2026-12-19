import { type JobsOptions, Queue } from 'bullmq';

import { logger } from '../lib/logger.js';
import { redis } from '../lib/redis.js';

// The producer side: the API adds jobs here and worker.ts, a separate process, runs them. Payloads
// hold ids only. The worker reads the rest from Postgres, so a late job never acts on old data.

/** Something that happened to somebody, which they may want to be told about. */
export type NotificationJob =
  | { type: 'follow'; actorId: string; userId: string }
  | { type: 'like' | 'repost'; actorId: string; postId: string }
  | { type: 'comment'; commentId: string };

export interface JobPayloads {
  /** Tell someone about a like, comment, repost or follow. */
  notifications: NotificationJob;
  /** Put a new post into its author's followers' Following caches. */
  'feed-fanout': { postId: string };
  /** Delete an image nothing shows any more from Cloudinary. */
  media: { publicId: string };
}
export type QueueName = keyof JobPayloads;

export const QUEUE_NAMES = [
  'notifications',
  'feed-fanout',
  'media',
] as const satisfies readonly QueueName[];

/** Keeps our keys apart from any other project using BullMQ on the same Redis. */
export const QUEUE_PREFIX = 'devconnect';

export const JOB_RETRIES = 3;
export const JOB_BACKOFF_MS = 5_000;

export const JOB_OPTIONS = {
  // The first try, then three retries after 5, 10 and 20 seconds.
  attempts: 1 + JOB_RETRIES,
  backoff: { type: 'exponential', delay: JOB_BACKOFF_MS },
  // BullMQ ignores a job whose id it still has, so finished ones must go: liking, unliking and
  // liking again is a new job.
  removeOnComplete: true,
  // Kept until the worker has moved them to the dead-letter list (dead-letter.ts).
  removeOnFail: false,
} satisfies JobsOptions;

const queues = new Map<string, Queue>();

/** The queue with this name, created on first use. */
export function getQueue(name: string): Queue {
  let queue = queues.get(name);
  if (!queue) {
    queue = new Queue(name, {
      connection: redis,
      prefix: QUEUE_PREFIX,
      defaultJobOptions: JOB_OPTIONS,
      // Without Redis, adding a job fails at once instead of holding up the request.
      skipWaitingForReady: true,
    });
    queue.on('error', (err) => logger.trace({ err, queue: name }, 'queue error'));
    queues.set(name, queue);
  }
  return queue;
}

/**
 * Adds a job and says whether it worked. Never throws: by now the request has done its own work,
 * which shouldn't fail because Redis is down. `jobId` names the work, so asking for the same thing
 * twice while it's waiting adds one job.
 */
async function enqueue<N extends QueueName>(
  name: N,
  jobId: string,
  data: JobPayloads[N],
): Promise<boolean> {
  try {
    // BullMQ doesn't allow ":" in ids.
    await getQueue(name).add(name, data, { jobId: encodeURIComponent(jobId) });
    return true;
  } catch (err) {
    logger.warn({ err, queue: name, jobId }, 'Could not add a background job');
    return false;
  }
}

export const enqueueFeedFanout = (postId: string) => enqueue('feed-fanout', postId, { postId });

export const enqueueImageDeletion = (publicId: string) => enqueue('media', publicId, { publicId });

export function enqueueNotification(job: NotificationJob): Promise<boolean> {
  switch (job.type) {
    case 'follow':
      return enqueue('notifications', `follow.${job.actorId}.${job.userId}`, job);
    case 'comment':
      return enqueue('notifications', `comment.${job.commentId}`, job);
    case 'like':
    case 'repost':
      return enqueue('notifications', `${job.type}.${job.actorId}.${job.postId}`, job);
  }
}

/** Lets go of the queues on shutdown. The Redis connection is shared and closed separately. */
export async function closeQueues(): Promise<void> {
  await Promise.allSettled([...queues.values()].map((queue) => queue.close()));
  queues.clear();
}
