import { and, desc, type SQL, sql } from 'drizzle-orm';

import { db } from '../db/client.js';
import { posts, users } from '../db/schema/index.js';
import {
  decodeOffsetCursor,
  encodeOffsetCursor,
  searchQuery,
  searchTerms,
} from '../lib/search-query.js';
import { skillTag } from '../lib/skill-tag.js';
import type { TagCount } from './discover.service.js';
import { type DiscoverFilters, peopleMatching, postsMatching } from './discover-filters.js';
import { loadPostsByIds, type Page, type PublicPost } from './posts.service.js';
import { getUsersByIds, type PublicUser } from './users.service.js';

export const SEARCH_TYPES = ['people', 'posts', 'tags'] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];
export const SEARCH_PAGE_SIZE = 20;

export interface SearchOptions extends DiscoverFilters {
  viewerId: string;
  cursor?: string;
}

/** Runs `load` for one page (and one row more, which says whether another page follows). */
async function pageAt<Row, Item>(
  q: string,
  cursor: string | undefined,
  load: (terms: string[], limit: number, offset: number) => Promise<Row[]>,
  toItems: (rows: Row[]) => Promise<Item[]> | Item[],
): Promise<Page<Item>> {
  const offset = decodeOffsetCursor(cursor);
  const terms = searchTerms(q);
  if (terms.length === 0) return { items: [], nextCursor: null };
  const rows = await load(terms, SEARCH_PAGE_SIZE + 1, offset);
  return {
    items: await toItems(rows.slice(0, SEARCH_PAGE_SIZE)),
    nextCursor:
      rows.length > SEARCH_PAGE_SIZE ? encodeOffsetCursor(offset + SEARCH_PAGE_SIZE) : null,
  };
}

const rank = (vector: typeof users.searchVector | typeof posts.searchVector, query: SQL) =>
  sql`ts_rank(${vector}, ${query})`;

/** People by name, handle, skills, headline, bio or location. An exact handle comes first. */
export function searchPeople(q: string, options: SearchOptions): Promise<Page<PublicUser>> {
  const handle = q.trim().replace(/^@/, '').toLowerCase();
  return pageAt(
    q,
    options.cursor,
    (terms, limit, offset) => {
      const query = searchQuery('people', terms);
      return db
        .select({ id: users.id })
        .from(users)
        .where(and(sql`${users.searchVector} @@ ${query}`, peopleMatching(options)))
        .orderBy(
          sql`${users.handle} = ${handle} desc`,
          desc(rank(users.searchVector, query)),
          desc(users.followersCount),
          users.id,
        )
        .limit(limit)
        .offset(offset);
    },
    async (rows) => {
      const people = await getUsersByIds(
        rows.map((r) => r.id),
        options.viewerId,
      );
      return rows.flatMap((r) => people.get(r.id) ?? []);
    },
  );
}

/** Posts by body or tags, most relevant first, then newest. */
export function searchPosts(q: string, options: SearchOptions): Promise<Page<PublicPost>> {
  return pageAt(
    q,
    options.cursor,
    (terms, limit, offset) => {
      const query = searchQuery('posts', terms);
      return db
        .select({ id: posts.id })
        .from(posts)
        .where(and(sql`${posts.searchVector} @@ ${query}`, postsMatching(options)))
        .orderBy(desc(rank(posts.searchVector, query)), desc(posts.createdAt), desc(posts.id))
        .limit(limit)
        .offset(offset);
    },
    (rows) =>
      loadPostsByIds(
        rows.map((r) => r.id),
        options.viewerId,
      ),
  );
}

/** Tags with every word searched for, most used first. An exact match comes first. */
export function searchTags(q: string, options: SearchOptions): Promise<Page<TagCount>> {
  const exact = skillTag(q);
  return pageAt(
    q,
    options.cursor,
    (terms, limit, offset) => {
      const query = searchQuery('tags', terms);
      const tagged = db
        .select({ tag: sql<string>`unnest(${posts.tags})`.as('tag') })
        .from(posts)
        // The index finds posts with a matching tag; their other tags are dropped below.
        .where(and(sql`${posts.searchVector} @@ ${query}`, postsMatching(options)))
        .as('tagged');
      const count = sql<number>`count(*)::int`;
      return (
        db
          .select({ tag: tagged.tag, posts: count })
          .from(tagged)
          .groupBy(tagged.tag)
          // After grouping, so each tag is matched once rather than once a post. min() keeps it
          // there: Postgres moves a HAVING without an aggregate back before the grouping.
          .having(
            sql`setweight(to_tsvector('pg_catalog.simple', public.search_words(min(${tagged.tag}))), 'A') @@ ${query}`,
          )
          .orderBy(sql`${tagged.tag} = ${exact} desc`, desc(count), tagged.tag)
          .limit(limit)
          .offset(offset)
      );
    },
    (rows) => rows,
  );
}
