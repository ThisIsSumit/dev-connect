import { fanOutPost } from '../services/following-cache.service.js';
import { deleteUnusedImage } from '../services/images.service.js';
import { createNotification } from '../services/notifications.service.js';
import type { JobPayloads, QueueName } from './queues.js';

/**
 * What the worker does with each queue's jobs. A job can run twice (a retry, or a worker that died
 * halfway), so each of these must leave the same result the second time. Throw to have it retried.
 */
export const processors: {
  [N in QueueName]: { concurrency: number; run: (data: JobPayloads[N]) => Promise<void> };
} = {
  notifications: { concurrency: 10, run: createNotification },
  // Up to 5,000 caches each, so fewer at once.
  'feed-fanout': { concurrency: 5, run: ({ postId }) => fanOutPost(postId) },
  media: { concurrency: 5, run: ({ publicId }) => deleteUnusedImage(publicId) },
};
