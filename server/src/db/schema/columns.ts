import { sql } from 'drizzle-orm';
import { customType, text, timestamp } from 'drizzle-orm/pg-core';

/** Postgres full-text search vector. Only ever generated and searched, so never selected. */
export const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' });

/** `timestamptz not null default now()`. */
export const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

/** `text[] not null default '{}'`. */
export const textArray = () =>
  text()
    .array()
    .notNull()
    .default(sql`'{}'::text[]`);
