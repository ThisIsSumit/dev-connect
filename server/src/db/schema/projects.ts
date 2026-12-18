import { sql } from 'drizzle-orm';
import { boolean, check, integer, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';

import { createdAt } from './columns.js';
import { users } from './users.js';

/**
 * A user's projects: the profile's Projects tab. Shaped like the app's `Repo`, whose `owner` is
 * the user's handle. Entered by hand (or seeded) until a GitHub integration fills it.
 */
export const projects = pgTable(
  'projects',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    description: text(),
    /** GitHub linguist name: TypeScript, Rust, … */
    language: text(),
    stars: integer().notNull().default(0),
    license: text(),
    /** Pinned projects come first. */
    pinned: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    // Also the index for "this user's projects".
    unique('projects_user_name_unique').on(t.userId, t.name),
    check('projects_stars_not_negative', sql`${t.stars} >= 0`),
  ],
);

export type ProjectRow = typeof projects.$inferSelect;
export type NewProjectRow = typeof projects.$inferInsert;
