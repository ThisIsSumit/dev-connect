import { fanOutPost } from '../services/following-cache.service.js';
import { deleteUnusedImage } from '../services/images.service.js';
import { notifyJobMatches } from '../services/job-matches.service.js';
import { sendMessagePush } from '../services/message-push.service.js';
import { createNotifications, pushNotification } from '../services/notifications.service.js';
import { checkPushReceipts } from '../services/push.service.js';
import type { JobPayloads, NotificationJob, QueueName } from './queues.js';

function runNotification(job: NotificationJob): Promise<void> {
  switch (job.type) {
    case 'push':
      return pushNotification(job.notificationId);
    case 'message':
      return sendMessagePush(job);
    case 'push-receipts':
      return checkPushReceipts(job.receipts);
    case 'match-jobs':
      return notifyJobMatches();
    default:
      return createNotifications(job);
  }
}

/**
 * What the worker does with each queue's jobs. A job can run twice (a retry, or a worker that died
 * halfway), so each of these must leave the same result the second time. Throw to have it retried.
 */
export const processors: {
  [N in QueueName]: { concurrency: number; run: (data: JobPayloads[N]) => Promise<void> };
} = {
  notifications: { concurrency: 10, run: runNotification },
  // Up to 5,000 caches each, so fewer at once.
  'feed-fanout': { concurrency: 5, run: ({ postId }) => fanOutPost(postId) },
  media: { concurrency: 5, run: ({ publicId }) => deleteUnusedImage(publicId) },
};
