import { and, eq, sql } from 'drizzle-orm';

import { db } from '../db/client.js';
import { bookmarks, comments, likes, posts, reposts } from '../db/schema/index.js';
import { enqueueNotification } from '../jobs/queues.js';
import { notFound } from '../lib/errors.js';
import {
  decodePostCursor,
  encodePostCursor,
  exactTimestamp,
  type PostKey,
} from '../lib/post-cursor.js';
import { isForeignKeyViolation } from '../lib/postgres-error.js';
import { loadPostsByIds, type Page, postNotFound, type PublicPost } from './posts.service.js';
import { getUserById, getUsersByIds, type PublicUser } from './users.service.js';

export const COMMENTS_PAGE_SIZE = 20;
export const BOOKMARKS_PAGE_SIZE = 20;

// ── Likes, reposts and bookmarks ─────────────────────────────────────────────

export const REACTIONS = ['like', 'repost', 'bookmark'] as const;
export type Reaction = (typeof REACTIONS)[number];

const TABLES = { like: likes, repost: reposts, bookmark: bookmarks } as const;

/** Whether the user now has the reaction on, and the post's count for it afterwards. */
export interface ReactionState {
  active: boolean;
  count: number;
}

/**
 * Turns a like, repost or bookmark on or off. Idempotent: liking twice leaves one like, removing
 * one that isn't there is fine. 404 POST_NOT_FOUND when the post doesn't exist.
 */
export async function setReaction(
  reaction: Reaction,
  userId: string,
  postId: string,
  active: boolean,
): Promise<ReactionState> {
  const table = TABLES[reaction];
  let added = false;
  try {
    if (active) {
      const rows = await db
        .insert(table)
        .values({ userId, postId })
        .onConflictDoNothing()
        .returning({ postId: table.postId });
      added = rows.length > 0;
    } else {
      await db.delete(table).where(and(eq(table.userId, userId), eq(table.postId, postId)));
    }
  } catch (err) {
    // Inserting for a post that doesn't exist breaks the foreign key.
    if (isForeignKeyViolation(err)) throw postNotFound();
    throw err;
  }

  const [row] = await db
    .select({
      exists: sql<boolean>`exists(select 1 from ${posts} where ${posts.id} = ${postId})`,
      count: sql<number>`(select count(*)::int from ${table} where ${table.postId} = ${postId})`,
    })
    .from(sql`(select 1) as one`);
  if (!row?.exists) throw postNotFound();
  // Bookmarks are private.
  if (added && reaction !== 'bookmark') {
    await enqueueNotification({ type: reaction, actorId: userId, postId });
  }
  return { active, count: row.count };
}

// ── Comments ─────────────────────────────────────────────────────────────────

/** The app's `Comment` (app/src/lib/types.ts). */
export interface PublicComment {
  id: string;
  postId: string;
  author: PublicUser;
  body: string;
  createdAt: string;
}

async function assertPostExists(postId: string): Promise<void> {
  const [row] = await db.select({ id: posts.id }).from(posts).where(eq(posts.id, postId)).limit(1);
  if (!row) throw postNotFound();
}

/** A post's comments, oldest first, so a thread reads top to bottom. */
export async function listComments(
  postId: string,
  options: { viewerId?: string; cursor?: string; limit?: number } = {},
): Promise<Page<PublicComment>> {
  const limit = options.limit ?? COMMENTS_PAGE_SIZE;
  const after = options.cursor ? decodePostCursor(options.cursor) : null;
  const [rows] = await Promise.all([
    db
      .select({
        id: comments.id,
        authorId: comments.authorId,
        body: comments.body,
        createdAt: comments.createdAt,
        at: exactTimestamp(comments.createdAt),
      })
      .from(comments)
      .where(
        and(
          eq(comments.postId, postId),
          after
            ? sql`(${comments.createdAt}, ${comments.id}) > (${after.at}::timestamptz, ${after.id}::uuid)`
            : undefined,
        ),
      )
      .orderBy(sql`${comments.createdAt} asc`, sql`${comments.id} asc`)
      .limit(limit + 1),
    assertPostExists(postId),
  ]);

  const page = rows.slice(0, limit);
  const authors = await getUsersByIds([...new Set(page.map((r) => r.authorId))], options.viewerId);
  const last = page.at(-1);
  return {
    items: page.flatMap((r) => {
      const author = authors.get(r.authorId);
      return author
        ? [{ id: r.id, postId, author, body: r.body, createdAt: r.createdAt.toISOString() }]
        : [];
    }),
    nextCursor: rows.length > limit && last ? encodePostCursor({ at: last.at, id: last.id }) : null,
  };
}

/** Adds a comment by `authorId` and returns it. 404 POST_NOT_FOUND when the post doesn't exist. */
export async function createComment(
  postId: string,
  authorId: string,
  body: string,
): Promise<PublicComment> {
  let row;
  try {
    [row] = await db.insert(comments).values({ postId, authorId, body }).returning();
  } catch (err) {
    if (isForeignKeyViolation(err)) throw postNotFound();
    throw err;
  }
  if (!row) throw new Error('Insert into comments returned no row');
  await enqueueNotification({ type: 'comment', commentId: row.id });
  const author = await getUserById(authorId, authorId);
  if (!author) throw notFound('Your profile no longer exists', 'USER_NOT_FOUND');
  return { id: row.id, postId, author, body: row.body, createdAt: row.createdAt.toISOString() };
}

// ── Bookmarks ────────────────────────────────────────────────────────────────

/** The posts a user saved, most recently saved first. Deleted posts drop out on their own. */
export async function listBookmarks(
  userId: string,
  options: { cursor?: string; limit?: number } = {},
): Promise<Page<PublicPost>> {
  const limit = options.limit ?? BOOKMARKS_PAGE_SIZE;
  const after: PostKey | null = options.cursor ? decodePostCursor(options.cursor) : null;
  const rows = await db
    .select({ postId: bookmarks.postId, at: exactTimestamp(bookmarks.createdAt) })
    .from(bookmarks)
    .where(
      and(
        eq(bookmarks.userId, userId),
        after
          ? sql`(${bookmarks.createdAt}, ${bookmarks.postId}) < (${after.at}::timestamptz, ${after.id}::uuid)`
          : undefined,
      ),
    )
    .orderBy(sql`${bookmarks.createdAt} desc`, sql`${bookmarks.postId} desc`)
    .limit(limit + 1);

  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    items: await loadPostsByIds(
      page.map((r) => r.postId),
      userId,
    ),
    nextCursor:
      rows.length > limit && last ? encodePostCursor({ at: last.at, id: last.postId }) : null,
  };
}
