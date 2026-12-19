import { sql } from 'drizzle-orm';
import { check, index, pgTable, primaryKey, text, uuid } from 'drizzle-orm/pg-core';

import { createdAt } from './columns.js';
import { posts } from './posts.js';
import { users } from './users.js';

const userRef = () =>
  uuid()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' });
const postRef = () =>
  uuid()
    .notNull()
    .references(() => posts.id, { onDelete: 'cascade' });

export const follows = pgTable(
  'follows',
  {
    followerId: userRef(),
    followeeId: userRef(),
    createdAt: createdAt(),
  },
  (t) => [
    // Also answers "does X follow Y" and serves the Following feed.
    primaryKey({ columns: [t.followerId, t.followeeId] }),
    // "Who follows X" and "who does X follow", newest first; the other id breaks ties for the cursor.
    index('follows_followee_created_at_idx').on(t.followeeId, t.createdAt, t.followerId),
    index('follows_follower_created_at_idx').on(t.followerId, t.createdAt, t.followeeId),
    check('follows_not_self', sql`${t.followerId} <> ${t.followeeId}`),
  ],
);

export const likes = pgTable(
  'likes',
  { userId: userRef(), postId: postRef(), createdAt: createdAt() },
  (t) => [
    // Also answers "did I like this post?" for the viewer state.
    primaryKey({ columns: [t.userId, t.postId] }),
    // Like counts, and who liked a post last.
    index('likes_post_created_at_idx').on(t.postId, t.createdAt, t.userId),
  ],
);

export const bookmarks = pgTable(
  'bookmarks',
  { userId: userRef(), postId: postRef(), createdAt: createdAt() },
  (t) => [
    primaryKey({ columns: [t.userId, t.postId] }),
    index('bookmarks_post_idx').on(t.postId),
    // The user's saved posts, most recently saved first; post_id breaks ties for the cursor.
    index('bookmarks_user_created_at_idx').on(t.userId, t.createdAt, t.postId),
  ],
);

export const reposts = pgTable(
  'reposts',
  { userId: userRef(), postId: postRef(), createdAt: createdAt() },
  (t) => [
    primaryKey({ columns: [t.userId, t.postId] }),
    index('reposts_post_created_at_idx').on(t.postId, t.createdAt, t.userId),
    // Reposts appear in the reposter's profile and their followers' feeds.
    index('reposts_user_created_at_idx').on(t.userId, t.createdAt),
  ],
);

export const comments = pgTable(
  'comments',
  {
    id: uuid().primaryKey().defaultRandom(),
    postId: postRef(),
    authorId: userRef(),
    body: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    // A post's thread, oldest first (id breaks ties for the cursor); also comment counts.
    index('comments_post_created_at_idx').on(t.postId, t.createdAt, t.id),
    index('comments_author_idx').on(t.authorId),
    check('comments_body_not_empty', sql`length(trim(${t.body})) > 0`),
  ],
);

export type CommentRow = typeof comments.$inferSelect;
