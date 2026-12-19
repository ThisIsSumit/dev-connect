import { index, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { users } from './users.js';

export const devicePlatform = pgEnum('device_platform', ['ios', 'android']);

/** Phones that get push notifications. Signing out removes the phone. */
export const devices = pgTable(
  'devices',
  {
    /** Expo push token, one per installed app. Whoever signed in last on the phone has it. */
    token: text().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    platform: devicePlatform().notNull(),
    /** The app sends its token each time it starts. */
    lastSeenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('devices_user_last_seen_at_idx').on(t.userId, t.lastSeenAt)],
);
