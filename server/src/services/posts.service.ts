import { and, desc, eq, lt, or, sql } from 'drizzle-orm';

import { db } from '../db/client.js';
import { qualified } from '../db/qualified.js';
import { bookmarks, comments, likes, type PostRow, posts, reposts } from '../db/schema/index.js';
import type { Repo } from '../db/schema/posts.js';
import { badRequest } from '../lib/errors.js';
import type { PublicUser } from './users.service.js';

/** The app's `PostAttachment`. */
export type PostAttachment =
  | { type: 'code'; language: string; filename?: string; code: string }
  | { type: 'repo'; repo: Repo }
  | { type: 'image'; uri: string; alt: string; aspectRatio?: number };

/** The app's `Post` (app/src/lib/types.ts). */
export interface PublicPost {
  id: string;
  author: PublicUser;
  kind: 'post' | 'question';
  createdAt: string;
  status?: 'shipped' | 'open-to-work';
  body: string;
  attachment?: PostAttachment;
  tags: string[];
  stats: { likes: number; comments: number; reposts: number; bookmarks: number };
  /** The signed-in viewer's state. Left out for anonymous requests. */
  viewer?: { liked: boolean; reposted: boolean; bookmarked: boolean };
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

const postId = qualified(posts, 'id');
export const countOf = (table: typeof likes | typeof reposts | typeof bookmarks) =>
  sql<number>`(select count(*)::int from ${table} where ${qualified(table, 'post_id')} = ${postId})`;
export const commentCount = sql<number>`(select count(*)::int from ${comments} where ${qualified(comments, 'post_id')} = ${postId})`;
const viewerHas = (
  table: typeof likes | typeof reposts | typeof bookmarks,
  viewerId: string | undefined,
) =>
  viewerId
    ? sql<boolean>`exists(select 1 from ${table} where ${qualified(table, 'post_id')} = ${postId} and ${qualified(table, 'user_id')} = ${viewerId})`
    : sql<null>`null`;

function attachmentOf(row: PostRow): PostAttachment | undefined {
  if (row.code !== null && row.codeLang !== null) {
    return {
      type: 'code',
      language: row.codeLang,
      ...(row.codeFilename ? { filename: row.codeFilename } : {}),
      code: row.code,
    };
  }
  if (row.repo) return { type: 'repo', repo: row.repo };
  if (row.imageUrl) {
    return {
      type: 'image',
      uri: row.imageUrl,
      alt: row.imageAlt ?? '',
      ...(row.imageAspectRatio !== null ? { aspectRatio: row.imageAspectRatio } : {}),
    };
  }
  return undefined;
}

/** Keyset cursor: the last post's created_at and id, so new posts never shift a page. */
function encodeCursor(row: { createdAt: Date; id: string }): string {
  return Buffer.from(`${row.createdAt.toISOString()}|${row.id}`).toString('base64url');
}

function decodeCursor(cursor: string): { createdAt: Date; id: string } {
  const [iso, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  const createdAt = new Date(iso ?? '');
  if (!id || !/^[0-9a-f-]{36}$/i.test(id) || Number.isNaN(createdAt.getTime())) {
    throw badRequest('That cursor is not valid. Start from the first page.', 'INVALID_CURSOR');
  }
  return { createdAt, id };
}

/**
 * One user's posts, newest first. `author` is that user as the viewer sees them (every post has
 * the same author, so it's looked up once by the caller).
 */
export async function listPostsByAuthor(
  author: PublicUser,
  options: { viewerId?: string; cursor?: string; limit: number },
): Promise<Page<PublicPost>> {
  const after = options.cursor ? decodeCursor(options.cursor) : null;
  const rows = await db
    .select({
      post: posts,
      likes: countOf(likes),
      comments: commentCount,
      reposts: countOf(reposts),
      bookmarks: countOf(bookmarks),
      liked: viewerHas(likes, options.viewerId),
      reposted: viewerHas(reposts, options.viewerId),
      bookmarked: viewerHas(bookmarks, options.viewerId),
    })
    .from(posts)
    .where(
      and(
        eq(posts.authorId, author.id),
        after
          ? or(
              lt(posts.createdAt, after.createdAt),
              and(eq(posts.createdAt, after.createdAt), lt(posts.id, after.id)),
            )
          : undefined,
      ),
    )
    .orderBy(desc(posts.createdAt), desc(posts.id))
    // One extra row says whether there's another page.
    .limit(options.limit + 1);

  const page = rows.slice(0, options.limit);
  const last = page.at(-1);
  return {
    items: page.map((r) => {
      const attachment = attachmentOf(r.post);
      return {
        id: r.post.id,
        author,
        kind: r.post.kind,
        createdAt: r.post.createdAt.toISOString(),
        ...(r.post.status ? { status: r.post.status } : {}),
        body: r.post.body,
        ...(attachment ? { attachment } : {}),
        tags: r.post.tags,
        stats: { likes: r.likes, comments: r.comments, reposts: r.reposts, bookmarks: r.bookmarks },
        ...(r.liked === null
          ? {}
          : {
              viewer: {
                liked: r.liked,
                reposted: Boolean(r.reposted),
                bookmarked: Boolean(r.bookmarked),
              },
            }),
      };
    }),
    nextCursor: rows.length > options.limit && last ? encodeCursor(last.post) : null,
  };
}
