import { boolean, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';

import { textArray } from './columns.js';
import { users } from './users.js';

/**
 * Which notifications a user wants, one switch per kind. No row means the defaults (all on):
 * the row is written the first time they change something.
 */
export const notificationSettings = pgTable('notification_settings', {
  userId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  likes: boolean().notNull().default(true),
  comments: boolean().notNull().default(true),
  mentions: boolean().notNull().default(true),
  reposts: boolean().notNull().default(true),
  follows: boolean().notNull().default(true),
  jobs: boolean().notNull().default(true),
  messages: boolean().notNull().default(true),
  /**
   * Conversations that don't push. Firestore has the list the app shows (chatSettings), which only
   * its owner can read, so the app sends a copy.
   */
  mutedChats: textArray(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export type NotificationSettingsRow = typeof notificationSettings.$inferSelect;
