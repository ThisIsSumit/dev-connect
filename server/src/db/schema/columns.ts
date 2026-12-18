import { sql } from 'drizzle-orm';
import { text, timestamp } from 'drizzle-orm/pg-core';

/** `timestamptz not null default now()`. */
export const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

/** `text[] not null default '{}'`. */
export const textArray = () =>
  text()
    .array()
    .notNull()
    .default(sql`'{}'::text[]`);
