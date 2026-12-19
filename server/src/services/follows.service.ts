import { and, eq, sql } from 'drizzle-orm';

import { db } from '../db/client.js';
import { follows, users } from '../db/schema/index.js';
import { enqueueNotification } from '../jobs/queues.js';
import { badRequest, notFound } from '../lib/errors.js';
import { decodePostCursor, encodePostCursor, exactTimestamp } from '../lib/post-cursor.js';
import { isForeignKeyViolation } from '../lib/postgres-error.js';
import { forgetFollowingCache } from './following-cache.service.js';
import type { Page } from './posts.service.js';
import { getUsersByIds, type PublicUser } from './users.service.js';

export const FOLLOWS_PAGE_SIZE = 20;

/** Whether the viewer now follows them, and their follower count afterwards. */
export interface FollowState {
  following: boolean;
  followers: number;
}

const userNotFound = () => notFound('That profile no longer exists', 'USER_NOT_FOUND');

/**
 * Follows or unfollows `followeeId`. Idempotent: following twice leaves one follow, unfollowing
 * someone you don't follow is fine. A trigger on `follows` updates both people's counts in the
 * same transaction, and only when a row really changed. 400 CANNOT_FOLLOW_SELF, 404 USER_NOT_FOUND.
 */
export async function setFollow(
  followerId: string,
  followeeId: string,
  following: boolean,
): Promise<FollowState> {
  if (following && followerId === followeeId) {
    throw badRequest("You can't follow yourself", 'CANNOT_FOLLOW_SELF');
  }

  let changed;
  try {
    changed = following
      ? await db
          .insert(follows)
          .values({ followerId, followeeId })
          .onConflictDoNothing()
          .returning({ id: follows.followeeId })
      : await db
          .delete(follows)
          .where(and(eq(follows.followerId, followerId), eq(follows.followeeId, followeeId)))
          .returning({ id: follows.followeeId });
  } catch (err) {
    // Following someone who doesn't exist breaks the foreign key.
    if (isForeignKeyViolation(err)) throw userNotFound();
    throw err;
  }
  // The Following feed is cached per user and now has the wrong people in it.
  if (changed.length > 0) {
    await forgetFollowingCache(followerId);
    if (following) {
      await enqueueNotification({ type: 'follow', actorId: followerId, userId: followeeId });
    }
  }

  const [followee] = await db
    .select({ followers: users.followersCount })
    .from(users)
    .where(eq(users.id, followeeId))
    .limit(1);
  if (!followee) throw userNotFound();
  return { following, followers: followee.followers };
}

export const FOLLOW_LISTS = ['followers', 'following'] as const;
export type FollowList = (typeof FOLLOW_LISTS)[number];

/** Who follows `userId`, or who they follow, most recent first. */
export async function listFollows(
  list: FollowList,
  userId: string,
  options: { viewerId?: string; cursor?: string; limit?: number } = {},
): Promise<Page<PublicUser>> {
  const limit = options.limit ?? FOLLOWS_PAGE_SIZE;
  const after = options.cursor ? decodePostCursor(options.cursor) : null;
  const [of, other] =
    list === 'followers'
      ? [follows.followeeId, follows.followerId]
      : [follows.followerId, follows.followeeId];

  const rows = await db
    .select({ id: other, at: exactTimestamp(follows.createdAt) })
    .from(follows)
    .where(
      and(
        eq(of, userId),
        after
          ? sql`(${follows.createdAt}, ${other}) < (${after.at}::timestamptz, ${after.id}::uuid)`
          : undefined,
      ),
    )
    .orderBy(sql`${follows.createdAt} desc`, sql`${other} desc`)
    .limit(limit + 1);

  const page = rows.slice(0, limit);
  const people = await getUsersByIds(
    page.map((r) => r.id),
    options.viewerId,
  );
  const last = page.at(-1);
  return {
    items: page.flatMap((r) => people.get(r.id) ?? []),
    nextCursor: rows.length > limit && last ? encodePostCursor(last) : null,
  };
}
