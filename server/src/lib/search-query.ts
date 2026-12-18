import { type SQL, sql } from 'drizzle-orm';

import { invalidCursor } from './post-cursor.js';

export const MAX_SEARCH_TERMS = 8;

/** The words of a search, lowercase: "@Priya.codes" → ["priya", "codes"]. Empty for "++" or "#". */
export function searchTerms(q: string): string[] {
  const words =
    q
      .normalize('NFC')
      .toLowerCase()
      .match(/[\p{L}\p{N}\p{M}]+/gu) ?? [];
  return words.slice(0, MAX_SEARCH_TERMS);
}

/** `'word'` in tsquery syntax. Terms hold only letters, digits and marks, so quoting is safe. */
const lexeme = (term: string, suffix: string) =>
  sql`('''' || public.search_words(${term}::text) || ${`'${suffix}`}::text)`;

/**
 * A tsquery that needs every term, the last one as a prefix, since search runs while typing.
 * - `people`: each term as written (names, handles, skills) or stemmed (bios).
 * - `posts`: a tag as written or a body word stemmed. Words like "the" aren't indexed, so they're
 *   dropped instead of matching nothing.
 * - `tags`: tags only.
 * `terms` must not be empty.
 */
export function searchQuery(kind: 'people' | 'posts' | 'tags', terms: readonly string[]): SQL {
  const parts = terms.map((term, i) => {
    const prefix = i === terms.length - 1 ? ':*' : '';
    // ":A" or ":*A" limits a term to the tags part of posts.search_vector.
    const weight = (w: 'A' | 'B') => (prefix ? `${prefix}${w}` : `:${w}`);
    switch (kind) {
      case 'people':
        return sql`(to_tsquery('pg_catalog.simple', ${lexeme(term, prefix)}) || to_tsquery('pg_catalog.english', ${lexeme(term, prefix)}))`;
      case 'posts': {
        const body = sql`to_tsquery('pg_catalog.english', ${lexeme(term, weight('B'))})`;
        return sql`(case when numnode(${body}) = 0 then ''::tsquery else to_tsquery('pg_catalog.simple', ${lexeme(term, weight('A'))}) || ${body} end)`;
      }
      case 'tags':
        return sql`to_tsquery('pg_catalog.simple', ${lexeme(term, weight('A'))})`;
    }
  });
  return sql`(${sql.join(parts, sql` && `)})`;
}

/** `array['a', 'b']::text[]`. Drizzle turns a plain JS array into a parameter list instead. */
export const textArrayOf = (values: readonly string[]): SQL =>
  values.length === 0
    ? sql`'{}'::text[]`
    : sql`array[${sql.join(
        values.map((v) => sql`${v}`),
        sql`, `,
      )}]::text[]`;

// Search results are ordered by relevance, not by a column, so their cursor is a position.
const MAX_OFFSET = 1_000;

export const encodeOffsetCursor = (offset: number): string | null =>
  offset > MAX_OFFSET ? null : Buffer.from(`o|${offset}`).toString('base64url');

export function decodeOffsetCursor(cursor: string | undefined): number {
  if (cursor === undefined) return 0;
  const match = /^o\|(\d{1,4})$/.exec(Buffer.from(cursor, 'base64url').toString('utf8'));
  const offset = Number(match?.[1]);
  if (!match || offset > MAX_OFFSET) throw invalidCursor();
  return offset;
}
