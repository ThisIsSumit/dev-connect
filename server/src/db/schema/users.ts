import { sql } from 'drizzle-orm';
import { boolean, check, pgTable, text, uuid } from 'drizzle-orm/pg-core';

import { createdAt, textArray } from './columns.js';

/** Avatar fill colours the app can draw (theme token names). Null: the app picks one from the name. */
export const AVATAR_COLORS = ['accent', 'success', 'like', 'surface2'] as const;

export const users = pgTable(
  'users',
  {
    id: uuid().primaryKey().defaultRandom(),
    firebaseUid: text().notNull().unique('users_firebase_uid_unique'),
    /** Lowercase, without the leading @. */
    handle: text().notNull().unique('users_handle_unique'),
    name: text().notNull(),
    /** One-line role under the name, e.g. "Systems engineer · Maintainer of ferro-http". */
    headline: text().notNull().default(''),
    bio: text(),
    location: text(),
    website: text(),
    skills: textArray(),
    openToWork: boolean().notNull().default(false),
    avatarColor: text({ enum: AVATAR_COLORS }),
    createdAt: createdAt(),
  },
  (t) => [
    check('users_handle_format', sql`${t.handle} ~ '^[a-z0-9_.]{2,30}$'`),
    check(
      'users_avatar_color_valid',
      sql`${t.avatarColor} in (${sql.raw(AVATAR_COLORS.map((c) => `'${c}'`).join(', '))})`,
    ),
  ],
);

export type UserRow = typeof users.$inferSelect;
export type NewUserRow = typeof users.$inferInsert;
