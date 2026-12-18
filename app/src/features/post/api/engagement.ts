import {
  type InfiniteData,
  type QueryClient,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';

import { showToast } from '@/components/ui';
import {
  api,
  errorMessage,
  featureKey,
  flattenPages,
  useFeatureInfiniteQuery,
  useFeatureQuery,
  USE_MOCKS,
} from '@/lib/api';
import { useCommentStore } from '@/lib/stores/comments';
import { useLocalPostsStore } from '@/lib/stores/local-posts';
import { isActive, type Reaction, useReactionStore } from '@/lib/stores/reactions';
import type { Comment, Page, Post } from '@/lib/types';
import { commentsForPost, posts } from '@/mocks';

// Reactions, comments, the post screen and bookmarks follow `USE_MOCKS.posts`: mocked, everything
// stays on the device; live, it goes to /posts/:id/… and /me/bookmarks.

const enc = encodeURIComponent;
const MOCK_DELAY_MS = 300;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type PostPages = InfiniteData<Page<Post>, unknown>;

export const bookmarksKey = () => featureKey('posts', 'bookmarks');
const commentsKey = (postId: string) => featureKey('posts', 'comments', postId);

/** Posts made on this device haven't reached the API yet, so there's nothing to call it about. */
export const isLocalPost = (postId: string) => postId.startsWith('local-');

// ── Likes, reposts and bookmarks ─────────────────────────────────────────────

/**
 * POST /posts/:id/like | repost | bookmark turns it on, DELETE turns it off. Both are idempotent and
 * answer `{ active, count }`. Call it after setting the override in the reactions store: a failure
 * puts the override back (unless a later tap already changed it) and says so in a toast.
 */
export function useReactionMutation() {
  const queryClient = useQueryClient();
  // Callbacks here, not in mutate(): those only run for the latest call, and not after unmount.
  return useMutation({
    mutationFn: ({ postId, reaction, active }: ReactionChange) => {
      const path = `/posts/${enc(postId)}/${reaction}`;
      return active
        ? api.post<{ active: boolean; count: number }>(path)
        : api.delete<{ active: boolean; count: number }>(path);
    },
    onError: (error, { postId, reaction, active }) => {
      const store = useReactionStore.getState();
      if (store.overrides[reaction][postId] === active) store.set(reaction, postId, !active);
      showToast(errorMessage(error));
    },
    onSuccess: (_state, { reaction }) => {
      if (reaction === 'bookmark') void queryClient.invalidateQueries({ queryKey: bookmarksKey() });
    },
  });
}

type ReactionChange = { postId: string; reaction: Reaction; active: boolean };

// ── One post ─────────────────────────────────────────────────────────────────

/** A post a feed, profile, search, Bookmarks or the composer already has, so its screen opens at once. */
export function findLoadedPost(queryClient: QueryClient, postId: string): Post | undefined {
  for (const key of [
    featureKey('feed', 'posts'),
    featureKey('profile', 'posts'),
    featureKey('discover', 'search', 'posts'),
    bookmarksKey(),
  ]) {
    for (const [, data] of queryClient.getQueriesData<PostPages>({ queryKey: key })) {
      const post = flattenPages(data).find((p) => p.id === postId);
      if (post) return post;
    }
  }
  for (const list of Object.values(useLocalPostsStore.getState().byAccount)) {
    const post = list.find((p) => p.id === postId);
    if (post) return post;
  }
  return undefined;
}

/**
 * GET /posts/:id → Post (404 POST_NOT_FOUND). `post` is the API's copy, or until it arrives the one
 * a loaded list has, so the screen opens at once. Mocked, `post` is null when it's nowhere.
 */
export function usePost(postId: string) {
  const queryClient = useQueryClient();
  const query = useFeatureQuery<Post | null>({
    feature: 'posts',
    key: ['post', postId],
    mock: () => findLoadedPost(queryClient, postId) ?? posts.find((p) => p.id === postId) ?? null,
    fetch: (signal) => api.get<Post>(`/posts/${enc(postId)}`, { signal }),
    enabled: !isLocalPost(postId),
    persist: false,
  });
  const post = query.data ?? findLoadedPost(queryClient, postId) ?? null;
  return { ...query, post };
}

// ── Comments ─────────────────────────────────────────────────────────────────

/** GET /posts/:id/comments?cursor= → Page<Comment>, oldest first, 20 a page. */
export function useComments(postId: string) {
  return useFeatureInfiniteQuery<Comment>({
    feature: 'posts',
    key: ['comments', postId],
    mock: () => commentsForPost(postId),
    fetch: (cursor, signal) =>
      api.get<Page<Comment>>(`/posts/${enc(postId)}/comments`, {
        query: { cursor: cursor ?? undefined },
        signal,
      }),
    enabled: !isLocalPost(postId),
  });
}

/** Adds a sent comment to the end of the loaded thread (once: a later page may bring it again). */
function appendComment(queryClient: QueryClient, postId: string, comment: Comment) {
  queryClient.setQueryData<InfiniteData<Page<Comment>, unknown>>(commentsKey(postId), (data) => {
    if (!data || flattenPages(data).some((c) => c.id === comment.id)) return data;
    const pages = [...data.pages];
    const last = pages.at(-1);
    if (!last) return data;
    pages[pages.length - 1] = { ...last, items: [...last.items, comment] };
    return { ...data, pages };
  });
}

/**
 * POST /posts/:id/comments { body } → 201 Comment. Optimistic: `pending` shows at the end of the
 * thread (and raises the post's comment count) until the API answers. If it fails it's taken off
 * again, with a toast; pass `onError` to mutate() to give the text back.
 */
export function useAddComment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ post, pending }: { post: Post; pending: Comment }): Promise<Comment> => {
      if (USE_MOCKS.posts) {
        await wait(MOCK_DELAY_MS);
        return { ...pending, id: pending.id.replace(/^sending-/, 'local-') };
      }
      return api.post<Comment>(`/posts/${enc(post.id)}/comments`, { body: pending.body });
    },
    onMutate: ({ post, pending }) => useCommentStore.getState().add(post, pending),
    onSuccess: (comment, { post, pending }) => {
      // Into the thread first, then off the sending list, so it never blinks out.
      appendComment(queryClient, post.id, comment);
      useCommentStore.getState().settle(post.id, pending.id, false);
    },
    onError: (error, { post, pending }) => {
      useCommentStore.getState().settle(post.id, pending.id, true);
      showToast(`Your comment wasn't posted. ${errorMessage(error)}`);
    },
  });
}

/** A temporary id for a comment until the API gives it one. */
export const newPendingCommentId = () =>
  `sending-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

// ── Bookmarks ────────────────────────────────────────────────────────────────

/**
 * GET /me/bookmarks?cursor= → Page<Post>, most recently saved first. Mocked: the mock posts
 * bookmarked so far.
 */
export function useBookmarks() {
  return useFeatureInfiniteQuery<Post>({
    feature: 'posts',
    key: ['bookmarks'],
    mock: () => {
      const { overrides } = useReactionStore.getState();
      return posts.filter((post) => isActive(post, 'bookmark', overrides));
    },
    fetch: (cursor, signal) =>
      api.get<Page<Post>>('/me/bookmarks', { query: { cursor: cursor ?? undefined }, signal }),
  });
}

/** Puts a just-bookmarked post on top of a loaded Bookmarks list. */
export function addToBookmarks(queryClient: QueryClient, post: Post) {
  queryClient.setQueryData<PostPages>(bookmarksKey(), (data) => {
    const [first, ...rest] = data?.pages ?? [];
    if (!data || !first || flattenPages(data).some((p) => p.id === post.id)) return data;
    return { ...data, pages: [{ ...first, items: [post, ...first.items] }, ...rest] };
  });
}
