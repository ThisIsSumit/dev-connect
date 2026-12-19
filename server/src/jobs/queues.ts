import { type JobsOptions, Queue } from 'bullmq';

import { logger } from '../lib/logger.js';
import { redis } from '../lib/redis.js';

// The producer side: the API adds jobs here and worker.ts, a separate process, runs them. Payloads
// hold ids only. The worker reads the rest from Postgres, so a late job never acts on old data.

/** Something that happened, which people may want to be told about. */
export type NotificationEvent =
  | { type: 'follow'; actorId: string; userId: string }
  | { type: 'like' | 'repost'; actorId: string; postId: string }
  /** The post's author, and anyone mentioned in it. */
  | { type: 'comment'; commentId: string }
  /** Anyone mentioned in it. */
  | { type: 'post'; postId: string };

/**
 * A chat message to push. The exception to "ids only": it's in Firestore, where the worker can't
 * read it, so the job carries the preview the API read.
 */
export interface MessagePushJob {
  type: 'message';
  messageId: string;
  conversationId: string;
  /** Profile ids. */
  senderId: string;
  recipientId: string;
  recipientUid: string;
  preview: string;
  /** Milliseconds since the epoch. */
  sentAt: number;
}

export type NotificationJob =
  | NotificationEvent
  | MessagePushJob
  /** Send a saved notification to its owner's phones. */
  | { type: 'push'; notificationId: string }
  /** Find out what became of sent pushes: receipt id → push token. */
  | { type: 'push-receipts'; receipts: Record<string, string> }
  /** Look for new jobs that fit people's skills. Scheduled by worker.ts. */
  | { type: 'match-jobs' };

export interface JobPayloads {
  /** Tell people what happened, in the app and on their phones. */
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
  delay = 0,
): Promise<boolean> {
  try {
    // BullMQ doesn't allow ":" in ids.
    await getQueue(name).add(name, data, { jobId: encodeURIComponent(jobId), delay });
    return true;
  } catch (err) {
    logger.warn({ err, queue: name, jobId }, 'Could not add a background job');
    return false;
  }
}

export const enqueueFeedFanout = (postId: string) => enqueue('feed-fanout', postId, { postId });

export const enqueueImageDeletion = (publicId: string) => enqueue('media', publicId, { publicId });

export function enqueueNotification(job: NotificationEvent): Promise<boolean> {
  switch (job.type) {
    case 'post':
      return enqueue('notifications', `post.${job.postId}`, job);
    case 'follow':
      return enqueue('notifications', `follow.${job.actorId}.${job.userId}`, job);
    case 'comment':
      return enqueue('notifications', `comment.${job.commentId}`, job);
    case 'like':
    case 'repost':
      return enqueue('notifications', `${job.type}.${job.actorId}.${job.postId}`, job);
  }
}

/** `delay` in ms. `key` tells pushes for the same notification apart; without it there's one. */
export const enqueuePush = (notificationId: string, { delay = 0, key = '' } = {}) =>
  enqueue(
    'notifications',
    `push.${notificationId}.${key}`,
    { type: 'push', notificationId },
    delay,
  );

export const enqueueMessagePush = (job: MessagePushJob) =>
  enqueue('notifications', `message.${job.messageId}`, job);

/** Expo says to wait about this long before asking for receipts. */
const RECEIPTS_AFTER_MS = 15 * 60 * 1000;

export const enqueuePushReceipts = (receipts: Record<string, string>) =>
  enqueue(
    'notifications',
    `receipts.${Object.keys(receipts)[0]}`,
    { type: 'push-receipts', receipts },
    RECEIPTS_AFTER_MS,
  );

const MATCH_JOBS_EVERY_MS = 10 * 60 * 1000;

/** Has job matches looked for every ten minutes, however many workers there are. */
export async function scheduleJobMatches(): Promise<void> {
  await getQueue('notifications').upsertJobScheduler(
    'match-jobs',
    { every: MATCH_JOBS_EVERY_MS },
    { name: 'notifications', data: { type: 'match-jobs' } satisfies NotificationJob },
  );
}

/** Lets go of the queues on shutdown. The Redis connection is shared and closed separately. */
export async function closeQueues(): Promise<void> {
  await Promise.allSettled([...queues.values()].map((queue) => queue.close()));
  queues.clear();
}
