import { sql } from 'drizzle-orm';
import { char, check, index, integer, pgEnum, pgTable, text, uuid } from 'drizzle-orm/pg-core';

import { createdAt, textArray } from './columns.js';
import { users } from './users.js';

export const workMode = pgEnum('work_mode', ['remote', 'hybrid', 'onsite']);

export const jobs = pgTable(
  'jobs',
  {
    id: uuid().primaryKey().defaultRandom(),
    title: text().notNull(),
    company: text().notNull(),
    location: text().notNull(),
    mode: workMode().notNull(),
    /** Yearly, in `salaryCurrency`. All three are set or none. */
    salaryMin: integer(),
    salaryMax: integer(),
    /** ISO 4217, e.g. EUR. */
    salaryCurrency: char({ length: 3 }),
    tags: textArray(),
    /** Who shared it, when it came through someone's post. */
    postedById: uuid().references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    // "Jobs for you", newest first.
    index('jobs_created_at_idx').on(t.createdAt),
    // Matching jobs to skills: `tags && user.skills`.
    index('jobs_tags_idx').using('gin', t.tags),
    index('jobs_posted_by_idx').on(t.postedById),
    check(
      'jobs_salary_complete',
      sql`num_nulls(${t.salaryMin}, ${t.salaryMax}, ${t.salaryCurrency}) in (0, 3)`,
    ),
    check('jobs_salary_range', sql`${t.salaryMin} <= ${t.salaryMax}`),
  ],
);

export type JobRow = typeof jobs.$inferSelect;
