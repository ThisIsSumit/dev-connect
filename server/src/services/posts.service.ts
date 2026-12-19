import { and, eq, getTableColumns, inArray, sql } from 'drizzle-orm';

import { db } from '../db/client.js';
import { qualified } from '../db/qualified.js';
import {
  bookmarks,
  comments,
  likes,
  type NewPostRow,
  type PostRow,
  posts,
  reposts,
} from '../db/schema/index.js';
import type { Repo } from '../db/schema/posts.js';
import { enqueueFeedFanout, enqueueNotification } from '../jobs/queues.js';
import type { CodeLanguage } from '../lib/code-languages.js';
import { AppError, badRequest, notFound } from '../lib/errors.js';
import { mentionedHandles } from '../lib/mentions.js';
import {
  decodePostCursor,
  encodePostCursor,
  exactCreatedAt,
  newestFirst,
  olderThan,
} from '../lib/post-cursor.js';
import { checkPostImageUrl } from '../lib/post-images.js';
import { fetchGitHubRepo } from './github-repos.service.js';
import { getUserById, getUsersByIds, type PublicUser } from './users.service.js';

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

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- only leaving it out
const { searchVector: _searchVector, ...postRowColumns } = getTableColumns(posts);

/** A post row with its counts and the viewer's state, as toPublicPost reads it. */
const postColumns = (viewerId: string | undefined) => ({
  post: postRowColumns,
  at: exactCreatedAt,
  likes: countOf(likes),
  comments: commentCount,
  reposts: countOf(reposts),
  bookmarks: countOf(bookmarks),
  liked: viewerHas(likes, viewerId),
  reposted: viewerHas(reposts, viewerId),
  bookmarked: viewerHas(bookmarks, viewerId),
});

type PostRowWithStats = {
  post: PostRow;
  likes: number;
  comments: number;
  reposts: number;
  bookmarks: number;
  liked: boolean | null;
  reposted: boolean | null;
  bookmarked: boolean | null;
};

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

function toPublicPost(r: PostRowWithStats, author: PublicUser): PublicPost {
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
}

/**
 * Posts by id, in the order given, with their authors as the viewer sees them. Ids that no longer
 * exist (deleted posts still in a feed cache) are left out.
 */
export async function loadPostsByIds(
  ids: readonly string[],
  viewerId?: string,
): Promise<PublicPost[]> {
  if (ids.length === 0) return [];
  const rows = await db
    .select(postColumns(viewerId))
    .from(posts)
    .where(inArray(posts.id, [...ids]));
  const authors = await getUsersByIds([...new Set(rows.map((r) => r.post.authorId))], viewerId);
  const byId = new Map(rows.map((r) => [r.post.id, r]));
  return ids.flatMap((id) => {
    const row = byId.get(id);
    const author = row && authors.get(row.post.authorId);
    return row && author ? [toPublicPost(row, author)] : [];
  });
}

/**
 * One user's posts, newest first. `author` is that user as the viewer sees them (every post has
 * the same author, so it's looked up once by the caller).
 */
export async function listPostsByAuthor(
  author: PublicUser,
  options: { viewerId?: string; cursor?: string; limit: number },
): Promise<Page<PublicPost>> {
  const after = options.cursor ? decodePostCursor(options.cursor) : null;
  const rows = await db
    .select(postColumns(options.viewerId))
    .from(posts)
    .where(and(eq(posts.authorId, author.id), after ? olderThan(after) : undefined))
    .orderBy(...newestFirst)
    // One extra row says whether there's another page.
    .limit(options.limit + 1);

  const page = rows.slice(0, options.limit);
  const last = page.at(-1);
  return {
    items: page.map((r) => toPublicPost(r, author)),
    nextCursor:
      rows.length > options.limit && last
        ? encodePostCursor({ at: last.at, id: last.post.id })
        : null,
  };
}

/** What the composer sends (validated by the route). */
export interface NewPost {
  body: string;
  tags: string[];
  attachment?:
    | { type: 'code'; language: CodeLanguage; filename?: string; code: string }
    | { type: 'image'; url: string; alt: string; aspectRatio: number }
    | { type: 'repo'; owner: string; name: string };
}

async function attachmentColumns(
  attachment: NewPost['attachment'],
  firebaseUid: string,
): Promise<Partial<NewPostRow>> {
  switch (attachment?.type) {
    case undefined:
      return {};
    case 'code':
      return {
        code: attachment.code,
        codeLang: attachment.language,
        codeFilename: attachment.filename ?? null,
      };
    case 'image': {
      const check = checkPostImageUrl(attachment.url, firebaseUid);
      if (check === 'not-configured') {
        throw new AppError(503, 'IMAGES_NOT_CONFIGURED', "Images can't be posted yet");
      }
      if (check === 'not-allowed') {
        throw badRequest('Upload the image from the app, then post it', 'IMAGE_URL_INVALID');
      }
      return {
        imageUrl: attachment.url,
        imageAlt: attachment.alt,
        imageAspectRatio: attachment.aspectRatio,
      };
    }
    case 'repo':
      // Looked up here, not taken from the client, so the card shows what GitHub says.
      return { repo: await fetchGitHubRepo(attachment.owner, attachment.name) };
  }
}

/**
 * Creates a post by `author` and returns it as the feed shows it. Followers' Following caches are
 * updated by a background job (fan-out on write), so posting doesn't wait for them.
 */
export async function createPost(
  author: { id: string; firebaseUid: string },
  input: NewPost,
): Promise<PublicPost> {
  const columns = await attachmentColumns(input.attachment, author.firebaseUid);
  const [row] = await db
    .insert(posts)
    // Set here rather than by now(), at millisecond precision, so the Redis score made from this
    // Date matches the stored value exactly.
    .values({
      authorId: author.id,
      kind: 'post',
      body: input.body,
      tags: input.tags,
      createdAt: new Date(),
      ...columns,
    })
    .returning(postRowColumns);
  if (!row) throw new Error('Insert into posts returned no row');
  const user = await getUserById(author.id, author.id);
  if (!user) throw notFound('Your profile no longer exists', 'USER_NOT_FOUND');

  await enqueueFeedFanout(row.id);
  if (mentionedHandles(row.body).length > 0) {
    await enqueueNotification({ type: 'post', postId: row.id });
  }
  return toPublicPost(
    {
      post: row,
      likes: 0,
      comments: 0,
      reposts: 0,
      bookmarks: 0,
      liked: false,
      reposted: false,
      bookmarked: false,
    },
    user,
  );
}

export const postNotFound = () => notFound('That post no longer exists', 'POST_NOT_FOUND');

/** One post as the viewer sees it; 404 POST_NOT_FOUND when it doesn't exist. */
export async function getPost(id: string, viewerId?: string): Promise<PublicPost> {
  const [post] = await loadPostsByIds([id], viewerId);
  if (!post) throw postNotFound();
  return post;
}
