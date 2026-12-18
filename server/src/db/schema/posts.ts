import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgEnum, pgTable, real, text, uuid } from 'drizzle-orm/pg-core';

import { createdAt, textArray, tsvector } from './columns.js';
import { users } from './users.js';

/** A GitHub repository shown as a card. Same shape as `Repo` in the app's lib/types.ts. */
export interface Repo {
  owner: string;
  name: string;
  description?: string;
  language?: string;
  stars: number;
  license?: string;
  /** Pinned to the top of the owner's Projects tab. */
  pinned?: boolean;
}

/** Questions show in the Feed's Q&A tab. */
export const postKind = pgEnum('post_kind', ['post', 'question']);
export const postStatus = pgEnum('post_status', ['shipped', 'open-to-work']);

export const posts = pgTable(
  'posts',
  {
    id: uuid().primaryKey().defaultRandom(),
    authorId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: postKind().notNull().default('post'),
    status: postStatus(),
    body: text().notNull(),
    // At most one attachment: a code snippet, a repo card or an image.
    code: text(),
    /** Prism language id: typescript, rust, go, … */
    codeLang: text(),
    codeFilename: text(),
    repo: jsonb().$type<Repo>(),
    imageUrl: text(),
    imageAlt: text(),
    /** Width / height, so the feed can reserve space before the image loads. */
    imageAspectRatio: real(),
    /** Lowercase, without the leading #. */
    tags: textArray(),
    createdAt: createdAt(),
    /** For GET /search: tags (A, as written) and the body (B, stemmed). */
    searchVector: tsvector().generatedAlwaysAs(
      sql`setweight(to_tsvector('pg_catalog.simple', public.search_words(tags)), 'A') || setweight(to_tsvector('pg_catalog.english', public.search_words(body)), 'B')`,
    ),
  },
  (t) => [
    // Indexes on (…, created_at, id) are ascending on purpose: Postgres scans them backwards for
    // `order by created_at desc, id desc`. A `desc` index (Drizzle emits DESC NULLS LAST) doesn't
    // match that order (DESC implies NULLS FIRST), so the planner would sort every row instead.
    // Global feed ("For you") and keyset pagination: newest first, id breaks ties.
    index('posts_created_at_idx').on(t.createdAt, t.id),
    // Profile posts and the Following feed (posts by the people you follow).
    index('posts_author_created_at_idx').on(t.authorId, t.createdAt, t.id),
    // Q&A tab.
    index('posts_questions_idx')
      .on(t.createdAt, t.id)
      .where(sql`${t.kind} = 'question'`),
    // Tag pages and search: `tags @> array['rust']`.
    index('posts_tags_idx').using('gin', t.tags),
    index('posts_search_idx').using('gin', t.searchVector),
    check('posts_one_attachment', sql`num_nonnulls(${t.code}, ${t.repo}, ${t.imageUrl}) <= 1`),
    check('posts_code_has_lang', sql`(${t.code} is null) = (${t.codeLang} is null)`),
    check('posts_image_has_alt', sql`${t.imageUrl} is null or ${t.imageAlt} is not null`),
  ],
);

/** A post as loaded: everything but the search vector, which only Postgres reads. */
export type PostRow = Omit<typeof posts.$inferSelect, 'searchVector'>;
export type NewPostRow = typeof posts.$inferInsert;
