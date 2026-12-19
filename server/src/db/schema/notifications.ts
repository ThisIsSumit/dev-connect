import { sql } from 'drizzle-orm';
import { check, index, pgEnum, pgTable, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { createdAt } from './columns.js';
import { jobs } from './jobs.js';
import { posts } from './posts.js';
import { comments } from './social.js';
import { users } from './users.js';

/**
 * The app's notification types, minus `star`: repos are GitHub data with no table here, so star
 * notifications wait for a GitHub integration.
 */
export const notificationType = pgEnum('notification_type', [
  'like',
  'comment',
  'mention',
  'repost',
  'follow',
  'job',
]);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Who receives it. */
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: notificationType().notNull(),
    /**
     * Who did it (liked, followed, shared the job, …). For likes and reposts, the latest when the
     * row was written. Null only for a job nobody here posted.
     */
    actorId: uuid().references(() => users.id, { onDelete: 'cascade' }),
    postId: uuid().references(() => posts.id, { onDelete: 'cascade' }),
    /**
     * The comment, for `comment` notifications and mentions in one; its body is the excerpt the
     * app shows.
     */
    commentId: uuid().references(() => comments.id, { onDelete: 'cascade' }),
    jobId: uuid().references(() => jobs.id, { onDelete: 'cascade' }),
    readAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    // The notifications screen, newest first.
    index('notifications_user_created_at_idx').on(t.userId, t.createdAt, t.id),
    // The unread badge: count where read_at is null.
    index('notifications_user_unread_idx')
      .on(t.userId)
      .where(sql`${t.readAt} is null`),
    // Foreign keys that cascade deletes need an index on this side.
    index('notifications_actor_idx').on(t.actorId),
    index('notifications_post_idx')
      .on(t.postId)
      .where(sql`${t.postId} is not null`),
    index('notifications_comment_idx')
      .on(t.commentId)
      .where(sql`${t.commentId} is not null`),
    // One per person and job, however often jobs are matched.
    uniqueIndex('notifications_job_user_idx')
      .on(t.jobId, t.userId)
      .where(sql`${t.jobId} is not null`),
    // All likes of a post are one notification, and so are its reposts.
    uniqueIndex('notifications_post_group_idx')
      .on(t.postId, t.type)
      .where(sql`${t.type} in ('like', 'repost')`),
    check('notifications_actor', sql`${t.type} = 'job' or ${t.actorId} is not null`),
    check('notifications_not_self', sql`${t.actorId} <> ${t.userId}`),
    // Each type points at exactly what it's about.
    check(
      'notifications_target',
      sql`case ${t.type}
        when 'follow' then num_nonnulls(${t.postId}, ${t.commentId}, ${t.jobId}) = 0
        when 'job' then ${t.jobId} is not null and num_nonnulls(${t.postId}, ${t.commentId}) = 0
        when 'comment' then ${t.postId} is not null and ${t.commentId} is not null and ${t.jobId} is null
        when 'mention' then ${t.postId} is not null and ${t.jobId} is null
        else ${t.postId} is not null and num_nonnulls(${t.commentId}, ${t.jobId}) = 0
      end`,
    ),
  ],
);

export type NotificationRow = typeof notifications.$inferSelect;
export type NewNotificationRow = typeof notifications.$inferInsert;
