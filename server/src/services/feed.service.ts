import { and, arrayContains, eq, gt, lte, ne, type SQL, sql } from 'drizzle-orm';

import { db } from '../db/client.js';
import { qualified } from '../db/qualified.js';
import { follows, likes, posts, reposts, users } from '../db/schema/index.js';
import { logger } from '../lib/logger.js';
import {
  compareKeys,
  decodePostCursor,
  encodePostCursor,
  exactCreatedAt,
  invalidCursor,
  isExactTimestamp,
  keyMicros,
  MAX_UUID,
  newestFirst,
  olderThan,
  type PostKey,
} from '../lib/post-cursor.js';
import { redis } from '../lib/redis.js';
import { FANOUT_MAX_FOLLOWERS, readFollowingCache } from './following-cache.service.js';
import {
  commentCount,
  countOf,
  loadPostsByIds,
  type Page,
  type PublicPost,
} from './posts.service.js';

export const FEED_PAGE_SIZE = 20;
/** For you ranks posts from this many days before the first page. */
export const FOR_YOU_WINDOW_DAYS = 7;
/** For you ranks this many posts once, then pages through that order. */
export const FOR_YOU_RANKED = 500;
const FOR_YOU_SNAPSHOT_SECONDS = 30 * 60;
/** Your own posts this recent open For you, so a post you just wrote doesn't move after a refresh. */
const OWN_RECENT_MINUTES = 10;
/** Score multiplier for posts tagged with one of your skills. */
export const SKILL_BOOST = 1.5;
/** The new-posts pill says "20+" past this. */
export const NEW_COUNT_MAX = 20;

export type FeedTab = 'following' | 'for-you' | 'questions';

/** A feed page. `asOf` is when the first page was made: the app asks for posts newer than it. */
export interface FeedPage extends Page<PublicPost> {
  asOf: string;
}

const nowIso = () => new Date().toISOString();

async function toPage(
  keys: PostKey[],
  viewerId: string,
  nextCursor: string | null,
  asOf: string,
): Promise<FeedPage> {
  return {
    items: await loadPostsByIds(
      keys.map((k) => k.id),
      viewerId,
    ),
    nextCursor,
    asOf,
  };
}

/** Newest first, page size + 1 rows, so the extra one says whether there's another page. */
async function keysWhere(
  where: SQL | undefined,
  limit: number,
  join?: 'follows',
): Promise<PostKey[]> {
  const query = db.select({ id: posts.id, at: exactCreatedAt }).from(posts);
  const joined =
    join === 'follows' ? query.innerJoin(follows, eq(follows.followeeId, posts.authorId)) : query;
  return joined
    .where(where)
    .orderBy(...newestFirst)
    .limit(limit);
}

function pageOf(keys: PostKey[]): { page: PostKey[]; nextCursor: string | null } {
  const page = keys.slice(0, FEED_PAGE_SIZE);
  const last = page.at(-1);
  return {
    page,
    nextCursor: keys.length > FEED_PAGE_SIZE && last ? encodePostCursor(last) : null,
  };
}

// ── Following ────────────────────────────────────────────────────────────────

/** Merges two newest-first lists, drops duplicate ids and keeps the first `limit`. */
export function mergePostKeys(
  a: readonly PostKey[],
  b: readonly PostKey[],
  limit: number,
): PostKey[] {
  const seen = new Set<string>();
  return [...a, ...b]
    .sort(compareKeys)
    .filter((key) => (seen.has(key.id) ? false : (seen.add(key.id), true)))
    .slice(0, limit);
}

/**
 * Posts by the people you follow, newest first. Small authors come from your Redis cache, big
 * ones (FANOUT_MAX_FOLLOWERS or more followers) from Postgres, merged per page. Without Redis, or
 * past the end of a full cache, the whole page comes from Postgres.
 */
export async function followingFeed(viewerId: string, cursor?: string): Promise<FeedPage> {
  const after = cursor ? decodePostCursor(cursor) : null;
  const want = FEED_PAGE_SIZE + 1;
  const mine = eq(follows.followerId, viewerId);
  const older = after ? olderThan(after) : undefined;

  const cached = await readFollowingCache(viewerId, after, want);
  let keys: PostKey[];
  if (!cached || (cached.keys.length < want && !cached.complete)) {
    keys = await keysWhere(and(mine, older), want, 'follows');
  } else {
    const bigAuthors = sql`exists (select 1 from ${users} where ${qualified(users, 'id')} = ${qualified(posts, 'author_id')} and ${qualified(users, 'followers_count')} >= ${FANOUT_MAX_FOLLOWERS})`;
    const big = await keysWhere(and(mine, bigAuthors, older), want, 'follows');
    keys = mergePostKeys(cached.keys, big, want);
  }
  const { page, nextCursor } = pageOf(keys);
  return toPage(page, viewerId, nextCursor, nowIso());
}

// ── Questions ────────────────────────────────────────────────────────────────

/** The Q&A tab: questions, newest first. */
export async function questionsFeed(viewerId: string, cursor?: string): Promise<FeedPage> {
  const after = cursor ? decodePostCursor(cursor) : null;
  const keys = await keysWhere(
    and(eq(posts.kind, 'question'), after ? olderThan(after) : undefined),
    FEED_PAGE_SIZE + 1,
  );
  const { page, nextCursor } = pageOf(keys);
  return toPage(page, viewerId, nextCursor, nowIso());
}

// ── Tags ─────────────────────────────────────────────────────────────────────

/** Posts with a tag (lowercase, without #), newest first. */
export async function tagFeed(viewerId: string, tag: string, cursor?: string): Promise<FeedPage> {
  const after = cursor ? decodePostCursor(cursor) : null;
  const keys = await keysWhere(
    and(arrayContains(posts.tags, [tag]), after ? olderThan(after) : undefined),
    FEED_PAGE_SIZE + 1,
  );
  const { page, nextCursor } = pageOf(keys);
  return toPage(page, viewerId, nextCursor, nowIso());
}

// ── For you ──────────────────────────────────────────────────────────────────

/** "React Native" → "react-native", to match post tags (stored lowercase, without #). */
export const skillTag = (skill: string) =>
  skill.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-');

/**
 * The For you score: engagement (likes + comments×2 + reposts×3, plus 1 so new posts can surface)
 * divided by (hours old + 2)^1.5, times SKILL_BOOST when a tag matches one of the viewer's skills.
 * Mirrors the SQL in rankForYou; kept here to test and document the formula.
 */
export function forYouScore(post: {
  likes: number;
  comments: number;
  reposts: number;
  hoursOld: number;
  matchesSkills: boolean;
}): number {
  const engagement = post.likes + post.comments * 2 + post.reposts * 3 + 1;
  return (engagement / (post.hoursOld + 2) ** 1.5) * (post.matchesSkills ? SKILL_BOOST : 1);
}

const windowStart = (asOf: string) =>
  new Date(Date.parse(asOf) - FOR_YOU_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();

/** Your posts from the last OWN_RECENT_MINUTES, then the top FOR_YOU_RANKED others by score. */
async function rankForYou(viewerId: string, asOf: string): Promise<string[]> {
  const [viewer] = await db
    .select({ skills: users.skills })
    .from(users)
    .where(eq(users.id, viewerId));
  const tags = [...new Set((viewer?.skills ?? []).map(skillTag).filter(Boolean))];
  const until = lte(posts.createdAt, sql`${asOf}::timestamptz`);

  const ownSince = new Date(Date.parse(asOf) - OWN_RECENT_MINUTES * 60 * 1000).toISOString();
  const own = await keysWhere(
    and(eq(posts.authorId, viewerId), until, gt(posts.createdAt, sql`${ownSince}::timestamptz`)),
    FEED_PAGE_SIZE,
  );

  const hoursOld = sql`extract(epoch from (${asOf}::timestamptz - ${posts.createdAt})) / 3600`;
  const engagement = sql`(${countOf(likes)} + 2 * ${commentCount} + 3 * ${countOf(reposts)} + 1)`;
  const boost = tags.length
    ? sql`case when ${posts.tags} && array[${sql.join(
        tags.map((tag) => sql`${tag}`),
        sql`, `,
      )}]::text[] then ${SKILL_BOOST}::float8 else 1.0 end`
    : sql`1`;
  const ranked = await db
    .select({ id: posts.id })
    .from(posts)
    .where(
      and(
        ne(posts.authorId, viewerId),
        until,
        gt(posts.createdAt, sql`${windowStart(asOf)}::timestamptz`),
      ),
    )
    .orderBy(
      sql`${engagement}::float8 / power(${hoursOld} + 2, 1.5) * ${boost} desc`,
      ...newestFirst,
    )
    .limit(FOR_YOU_RANKED);
  return [...own.map((k) => k.id), ...ranked.map((r) => r.id)];
}

const snapshotKey = (viewerId: string, asOf: string) =>
  `feed:for-you:${viewerId}:${keyMicros(asOf)}`;

/**
 * The ranked ids for a For you session, kept in Redis for FOR_YOU_SNAPSHOT_SECONDS so later pages
 * keep the same order while likes change. Ranked again (at the same asOf) if it expired or Redis
 * is down.
 */
async function rankedSnapshot(viewerId: string, asOf: string, fresh: boolean): Promise<string[]> {
  const key = snapshotKey(viewerId, asOf);
  if (!fresh) {
    try {
      const ids = await redis.lrange(key, 0, -1);
      if (ids.length) return ids;
    } catch (err) {
      logger.debug({ err }, 'For you snapshot unavailable');
    }
  }
  const ids = await rankForYou(viewerId, asOf);
  if (ids.length) {
    try {
      await redis
        .multi()
        .del(key)
        .rpush(key, ...ids)
        .expire(key, FOR_YOU_SNAPSHOT_SECONDS)
        .exec();
    } catch (err) {
      logger.debug({ err }, 'For you snapshot not saved');
    }
  }
  return ids;
}

type ForYouCursor =
  { phase: 'ranked'; asOf: string; offset: number } | { phase: 'older'; after: PostKey };

function encodeForYouCursor(cursor: ForYouCursor): string {
  const text =
    cursor.phase === 'ranked'
      ? `r|${cursor.asOf}|${cursor.offset}`
      : `c|${cursor.after.at}|${cursor.after.id}`;
  return Buffer.from(text).toString('base64url');
}

function decodeForYouCursor(cursor: string): ForYouCursor {
  const [phase, a = '', b = ''] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  if (phase === 'r' && isExactTimestamp(a) && /^\d{1,4}$/.test(b)) {
    return { phase: 'ranked', asOf: a, offset: Number(b) };
  }
  if (phase === 'c') {
    return {
      phase: 'older',
      after: decodePostCursor(Buffer.from(`${a}|${b}`).toString('base64url')),
    };
  }
  throw invalidCursor();
}

/**
 * For you: your posts from the last few minutes, then up to FOR_YOU_RANKED posts from the past
 * FOR_YOU_WINDOW_DAYS by score (ranked once per session), then older posts newest first. Your own
 * older posts aren't included; they're on your profile.
 */
export async function forYouFeed(viewerId: string, cursor?: string): Promise<FeedPage> {
  const state: ForYouCursor = cursor
    ? decodeForYouCursor(cursor)
    : { phase: 'ranked', asOf: nowIso(), offset: 0 };
  const notMine = ne(posts.authorId, viewerId);

  if (state.phase === 'older') {
    const keys = await keysWhere(and(notMine, olderThan(state.after)), FEED_PAGE_SIZE + 1);
    const page = keys.slice(0, FEED_PAGE_SIZE);
    const last = page.at(-1);
    const next =
      keys.length > FEED_PAGE_SIZE && last
        ? encodeForYouCursor({ phase: 'older', after: last })
        : null;
    return toPage(page, viewerId, next, nowIso());
  }

  const ranked = await rankedSnapshot(viewerId, state.asOf, !cursor);
  const ids = ranked.slice(state.offset, state.offset + FEED_PAGE_SIZE);
  if (state.offset + FEED_PAGE_SIZE < ranked.length) {
    const next = encodeForYouCursor({
      phase: 'ranked',
      asOf: state.asOf,
      offset: state.offset + FEED_PAGE_SIZE,
    });
    return { items: await loadPostsByIds(ids, viewerId), nextCursor: next, asOf: state.asOf };
  }

  // The ranking ran out: carry on with posts from before the window, newest first.
  const start: PostKey = { at: windowStart(state.asOf), id: MAX_UUID };
  const room = FEED_PAGE_SIZE - ids.length;
  const older = await keysWhere(and(notMine, olderThan(start)), room + 1);
  const fill = older.slice(0, room);
  const last = fill.at(-1) ?? start;
  const next = older.length > room ? encodeForYouCursor({ phase: 'older', after: last }) : null;
  return {
    items: await loadPostsByIds([...ids, ...fill.map((k) => k.id)], viewerId),
    nextCursor: next,
    asOf: state.asOf,
  };
}

// ── New posts ────────────────────────────────────────────────────────────────

/**
 * How many posts a tab would show that were created after `since` (a page's asOf), capped at
 * NEW_COUNT_MAX. Your own posts don't count: the app already shows them.
 */
export async function newPostCount(viewerId: string, tab: FeedTab, since: string): Promise<number> {
  const newer = and(gt(posts.createdAt, sql`${since}::timestamptz`), ne(posts.authorId, viewerId));
  const where =
    tab === 'following'
      ? and(newer, eq(follows.followerId, viewerId))
      : tab === 'questions'
        ? and(newer, eq(posts.kind, 'question'))
        : newer;
  const keys = await keysWhere(where, NEW_COUNT_MAX, tab === 'following' ? 'follows' : undefined);
  return keys.length;
}
