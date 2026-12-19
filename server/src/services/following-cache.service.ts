import { randomUUID } from 'node:crypto';

import { and, eq, lt } from 'drizzle-orm';

import { db } from '../db/client.js';
import { follows, posts, users } from '../db/schema/index.js';
import { logger } from '../lib/logger.js';
import {
  exactCreatedAt,
  keyMicros,
  microsToIso,
  newestFirst,
  type PostKey,
} from '../lib/post-cursor.js';
import { redis } from '../lib/redis.js';

/**
 * The Following feed's per-user cache: a Redis sorted set of post ids scored by created_at in
 * microseconds, so a page is a range query from the cursor down.
 *
 * - Authors with fewer than FANOUT_MAX_FOLLOWERS followers push each new post into every
 *   follower's cache (fan-out on write), as a background job.
 * - Posts by bigger authors never go into caches; the feed reads them from Postgres and merges
 *   them in (merge on read), so one post doesn't mean 100,000 writes.
 * - A cache is built from Postgres the first time it's read, keeps the newest FOLLOWING_CACHE_SIZE
 *   posts and expires CACHE_TTL_SECONDS after its last read, so inactive users cost nothing.
 * - Following or unfollowing someone deletes the follower's cache (forgetFollowingCache), so the
 *   next read rebuilds it.
 */
export const FANOUT_MAX_FOLLOWERS = 5_000;
export const FOLLOWING_CACHE_SIZE = 800;
const CACHE_TTL_SECONDS = 24 * 60 * 60;

/**
 * Scored -inf, so it sorts below every post. It keeps the key alive for people whose follows
 * haven't posted anything (Redis drops empty sets), which tells fan-out the cache is built.
 */
const SENTINEL = '~';

export const followingCacheKey = (userId: string) => `feed:following:${userId}`;

/** Marks the build in progress, so one that started before a follow or unfollow can't be saved after it. */
const buildKey = (userId: string) => `feed:following:build:${userId}`;
const BUILD_TTL_SECONDS = 60;

/** Saves a built cache (score, member pairs from ARGV[3]) only if its build mark, ARGV[1], still stands. */
const SAVE_BUILD = `
if redis.call('GET', KEYS[2]) ~= ARGV[1] then return 0 end
redis.call('DEL', KEYS[1], KEYS[2])
for i = 3, #ARGV, 2 do redis.call('ZADD', KEYS[1], ARGV[i], ARGV[i + 1]) end
redis.call('EXPIRE', KEYS[1], ARGV[2])
return 1`;

/**
 * Adds a post to a cache that already exists and trims it to ARGV[3] posts, keeping the sentinel
 * (rank 0). Missing caches are skipped: they're built with the post when next read.
 */
const ADD_IF_CACHED = `
if redis.call('EXISTS', KEYS[1]) == 0 then return 0 end
redis.call('ZADD', KEYS[1], ARGV[1], ARGV[2])
local size = redis.call('ZCARD', KEYS[1])
local keep = tonumber(ARGV[3]) + 1
if size > keep then redis.call('ZREMRANGEBYRANK', KEYS[1], 1, size - keep) end
return 1`;

/**
 * Fan-out on write: puts a new post into its author's followers' caches. The worker runs it for
 * each feed-fanout job (jobs/processors.ts). Adding a post that's already there changes nothing, so
 * it can run twice. Throws if any cache couldn't be updated, to have the job retried.
 */
export async function fanOutPost(postId: string): Promise<void> {
  const [post] = await db
    .select({ authorId: posts.authorId, at: exactCreatedAt, followers: users.followersCount })
    .from(posts)
    .innerJoin(users, eq(users.id, posts.authorId))
    .where(eq(posts.id, postId));
  // Deleted meanwhile, or too many followers: the feed merges those posts in when it's read.
  if (!post || post.followers === 0 || post.followers >= FANOUT_MAX_FOLLOWERS) return;

  const followers = await db
    .select({ id: follows.followerId })
    .from(follows)
    .where(eq(follows.followeeId, post.authorId));
  const score = keyMicros(post.at);
  const pipeline = redis.pipeline();
  for (const follower of followers) {
    pipeline.eval(
      ADD_IF_CACHED,
      1,
      followingCacheKey(follower.id),
      score,
      postId,
      FOLLOWING_CACHE_SIZE,
    );
  }
  // A pipeline reports each command's error in its results instead of throwing.
  const results = (await pipeline.exec()) ?? [];
  const failed = results.find(([err]) => err)?.[0];
  if (failed) throw failed;
}

/** The newest posts by the people `userId` follows who are small enough to fan out. */
function smallAuthorPosts(userId: string, limit: number): Promise<PostKey[]> {
  return db
    .select({ id: posts.id, at: exactCreatedAt })
    .from(posts)
    .innerJoin(follows, eq(follows.followeeId, posts.authorId))
    .innerJoin(users, eq(users.id, posts.authorId))
    .where(and(eq(follows.followerId, userId), lt(users.followersCount, FANOUT_MAX_FOLLOWERS)))
    .orderBy(...newestFirst)
    .limit(limit);
}

/** False when a follow, an unfollow or a newer build overtook this one, so nothing was saved. */
async function buildCache(userId: string): Promise<boolean> {
  const build = randomUUID();
  await redis.set(buildKey(userId), build, 'EX', BUILD_TTL_SECONDS);
  const keys = await smallAuthorPosts(userId, FOLLOWING_CACHE_SIZE);
  const members = keys.flatMap((k) => [keyMicros(k.at), k.id]);
  // A post fanned out between the query and this write is lost for this cache only, until it
  // expires and rebuilds.
  const saved = await redis.eval(
    SAVE_BUILD,
    2,
    followingCacheKey(userId),
    buildKey(userId),
    build,
    CACHE_TTL_SECONDS,
    '-inf',
    SENTINEL,
    ...members,
  );
  return saved === 1;
}

/**
 * Drops a user's cache after they follow or unfollow someone; the next read rebuilds it. Call it
 * once the change is committed. Never throws: without Redis the feed reads from Postgres anyway.
 */
export async function forgetFollowingCache(userId: string): Promise<void> {
  try {
    await redis.del(followingCacheKey(userId), buildKey(userId));
  } catch (err) {
    logger.warn({ err, userId }, 'Could not drop the Following feed cache');
  }
}

export interface CachedFollowing {
  /** Up to `limit` posts older than the cursor, newest first. */
  keys: PostKey[];
  /**
   * The cache holds every post by small authors (it never filled up and was trimmed), so running
   * out of keys means there are no more. Otherwise older posts must come from Postgres.
   */
  complete: boolean;
}

const toKeys = (reply: string[]): PostKey[] => {
  const keys: PostKey[] = [];
  for (let i = 0; i + 1 < reply.length; i += 2) {
    const id = reply[i];
    if (id && id !== SENTINEL) keys.push({ id, at: microsToIso(Number(reply[i + 1])) });
  }
  return keys;
};

/**
 * Reads up to `limit` cached posts older than `after`, building the cache first if needed. Null
 * when Redis can't be used or the cache was dropped meanwhile, so the caller falls back to Postgres.
 */
export async function readFollowingCache(
  userId: string,
  after: PostKey | null,
  limit: number,
): Promise<CachedFollowing | null> {
  const key = followingCacheKey(userId);
  try {
    if (!(await redis.exists(key)) && !(await buildCache(userId))) return null;

    let keys: PostKey[];
    if (after) {
      const micros = keyMicros(after.at);
      // Same microsecond as the cursor: only ids below the cursor's (rare, so fetched separately).
      const ties = toKeys(
        await redis.zrange(key, micros, micros, 'BYSCORE', 'REV', 'WITHSCORES'),
      ).filter((k) => k.id < after.id);
      const older = toKeys(
        await redis.zrange(
          key,
          `(${micros}`,
          '-inf',
          'BYSCORE',
          'REV',
          'LIMIT',
          0,
          limit,
          'WITHSCORES',
        ),
      );
      keys = [...ties, ...older].slice(0, limit);
    } else {
      keys = toKeys(
        await redis.zrange(key, '+inf', '-inf', 'BYSCORE', 'REV', 'LIMIT', 0, limit, 'WITHSCORES'),
      );
    }
    const [size] = await Promise.all([redis.zcard(key), redis.expire(key, CACHE_TTL_SECONDS)]);
    // Not even the sentinel: the viewer just followed or unfollowed someone.
    if (size === 0) return null;
    return { keys, complete: size - 1 < FOLLOWING_CACHE_SIZE };
  } catch (err) {
    logger.warn({ err }, 'Following feed cache unavailable; reading from Postgres');
    return null;
  }
}
