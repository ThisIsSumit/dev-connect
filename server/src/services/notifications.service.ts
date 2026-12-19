import { createHash } from 'node:crypto';

import { and, eq } from 'drizzle-orm';

import { db } from '../db/client.js';
import {
  comments,
  follows,
  likes,
  type NewNotificationRow,
  notifications,
  posts,
  reposts,
} from '../db/schema/index.js';
import type { NotificationJob } from '../jobs/queues.js';
import { isForeignKeyViolation } from '../lib/postgres-error.js';
import { getNotificationSettings, type NotificationKind } from './settings.service.js';

/** The setting that turns each type on or off. */
const SETTING: Record<NotificationJob['type'], NotificationKind> = {
  follow: 'follows',
  like: 'likes',
  repost: 'reposts',
  comment: 'comments',
};

/**
 * The same id for the same event every time, so running a job twice can't notify twice. Neither
 * can unliking and liking again.
 */
export function notificationId(job: NotificationJob): string {
  const about =
    job.type === 'comment'
      ? [job.commentId]
      : [job.actorId, job.type === 'follow' ? job.userId : job.postId];
  const hex = createHash('sha256')
    .update([job.type, ...about].join(':'))
    .digest('hex');
  // Version 8 is for custom uuids: https://www.rfc-editor.org/rfc/rfc9562#name-uuid-version-8
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

type Event = Pick<NewNotificationRow, 'userId' | 'actorId' | 'postId' | 'commentId' | 'createdAt'>;

/** Who to tell, and about what. Undefined if it was undone or deleted before the job ran. */
async function findEvent(job: NotificationJob): Promise<Event | undefined> {
  switch (job.type) {
    case 'follow': {
      const [row] = await db
        .select({
          userId: follows.followeeId,
          actorId: follows.followerId,
          createdAt: follows.createdAt,
        })
        .from(follows)
        .where(and(eq(follows.followerId, job.actorId), eq(follows.followeeId, job.userId)));
      return row;
    }
    case 'like':
    case 'repost': {
      const table = job.type === 'like' ? likes : reposts;
      const [row] = await db
        .select({
          userId: posts.authorId,
          actorId: table.userId,
          postId: table.postId,
          createdAt: table.createdAt,
        })
        .from(table)
        .innerJoin(posts, eq(posts.id, table.postId))
        .where(and(eq(table.userId, job.actorId), eq(table.postId, job.postId)));
      return row;
    }
    case 'comment': {
      const [row] = await db
        .select({
          userId: posts.authorId,
          actorId: comments.authorId,
          postId: comments.postId,
          commentId: comments.id,
          createdAt: comments.createdAt,
        })
        .from(comments)
        .innerJoin(posts, eq(posts.id, comments.postId))
        .where(eq(comments.id, job.commentId));
      return row;
    }
  }
}

/** Saves the notification for a like, repost, comment or follow, unless they've turned it off. */
export async function createNotification(job: NotificationJob): Promise<void> {
  const event = await findEvent(job);
  // Your own likes and comments on your own posts aren't news.
  if (!event || event.userId === event.actorId) return;
  const settings = await getNotificationSettings(event.userId);
  if (!settings[SETTING[job.type]]) return;
  try {
    await db
      .insert(notifications)
      .values({ id: notificationId(job), type: job.type, ...event })
      .onConflictDoNothing({ target: notifications.id });
  } catch (err) {
    // The post, comment or account was deleted in the meantime.
    if (!isForeignKeyViolation(err)) throw err;
  }
}
