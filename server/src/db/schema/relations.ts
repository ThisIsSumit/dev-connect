import { relations } from 'drizzle-orm';

import { jobs } from './jobs.js';
import { notifications } from './notifications.js';
import { posts } from './posts.js';
import { bookmarks, comments, follows, likes, reposts } from './social.js';
import { users } from './users.js';

// For Drizzle's relational queries, e.g. db.query.posts.findMany({ with: { author: true } }).

export const usersRelations = relations(users, ({ many }) => ({
  posts: many(posts),
  following: many(follows, { relationName: 'follower' }),
  followers: many(follows, { relationName: 'followee' }),
  notifications: many(notifications, { relationName: 'recipient' }),
}));

export const postsRelations = relations(posts, ({ one, many }) => ({
  author: one(users, { fields: [posts.authorId], references: [users.id] }),
  comments: many(comments),
  likes: many(likes),
  bookmarks: many(bookmarks),
  reposts: many(reposts),
}));

export const followsRelations = relations(follows, ({ one }) => ({
  follower: one(users, {
    fields: [follows.followerId],
    references: [users.id],
    relationName: 'follower',
  }),
  followee: one(users, {
    fields: [follows.followeeId],
    references: [users.id],
    relationName: 'followee',
  }),
}));

export const likesRelations = relations(likes, ({ one }) => ({
  user: one(users, { fields: [likes.userId], references: [users.id] }),
  post: one(posts, { fields: [likes.postId], references: [posts.id] }),
}));

export const bookmarksRelations = relations(bookmarks, ({ one }) => ({
  user: one(users, { fields: [bookmarks.userId], references: [users.id] }),
  post: one(posts, { fields: [bookmarks.postId], references: [posts.id] }),
}));

export const repostsRelations = relations(reposts, ({ one }) => ({
  user: one(users, { fields: [reposts.userId], references: [users.id] }),
  post: one(posts, { fields: [reposts.postId], references: [posts.id] }),
}));

export const commentsRelations = relations(comments, ({ one }) => ({
  post: one(posts, { fields: [comments.postId], references: [posts.id] }),
  author: one(users, { fields: [comments.authorId], references: [users.id] }),
}));

export const jobsRelations = relations(jobs, ({ one }) => ({
  postedBy: one(users, { fields: [jobs.postedById], references: [users.id] }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
    relationName: 'recipient',
  }),
  actor: one(users, { fields: [notifications.actorId], references: [users.id] }),
  post: one(posts, { fields: [notifications.postId], references: [posts.id] }),
  comment: one(comments, { fields: [notifications.commentId], references: [comments.id] }),
  job: one(jobs, { fields: [notifications.jobId], references: [jobs.id] }),
}));
