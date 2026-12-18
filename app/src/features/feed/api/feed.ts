import { useMutation, useQueryClient } from '@tanstack/react-query';

import { api, featureKey, useFeatureInfiniteQuery, useFeatureQuery } from '@/lib/api';
import type { ISODateString, Page, Post } from '@/lib/types';
import { posts } from '@/mocks';

export type FeedTab = 'for-you' | 'following' | 'qa';

/** A feed page from the API. `asOf` is when the first page was made (absent from mocks). */
type FeedPage = Page<Post> & { asOf?: ISODateString };

const PATHS: Record<FeedTab, string> = {
  'for-you': '/feed/for-you',
  following: '/feed/following',
  qa: '/feed/questions',
};

const MOCK_FILTERS: Record<FeedTab, (post: Post) => boolean> = {
  'for-you': () => true,
  following: (post) => Boolean(post.author.isFollowing),
  qa: (post) => post.kind === 'question',
};

/** How often the feed asks whether there are new posts. */
const NEW_POSTS_POLL_MS = 60_000;
/** The server stops counting here; the pill then says "20+ new posts". */
export const NEW_POSTS_MAX = 20;

const feedKey = (tab: FeedTab) => featureKey('feed', 'posts', tab);

/**
 * GET /feed/for-you | /feed/following | /feed/questions?cursor= → `{ items, nextCursor, asOf }`,
 * 20 posts a page.
 */
export function useFeed(tab: FeedTab) {
  const queryClient = useQueryClient();
  const query = useFeatureInfiniteQuery<Post>({
    feature: 'feed',
    key: ['posts', tab],
    mock: () => posts.filter(MOCK_FILTERS[tab]),
    fetch: (cursor, signal) =>
      api.get<FeedPage>(PATHS[tab], { query: { cursor: cursor ?? undefined }, signal }),
  });

  /**
   * Reloads from the top. Later pages are dropped first so only page one is fetched again (and
   * For you is ranked again), rather than every page scrolled through.
   */
  const refresh = async () => {
    queryClient.setQueryData<typeof query.data>(feedKey(tab), (data) =>
      data ? { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) } : data,
    );
    await query.refetch();
  };

  const asOf = (query.data?.pages[0] as FeedPage | undefined)?.asOf;
  return { ...query, refresh, asOf };
}

/**
 * GET /feed/:tab/new-count?since=<asOf> → `{ count }`: posts that arrived after the feed loaded.
 * Polled every minute while `enabled` and the app is in the foreground. Always 0 when mocked.
 */
export function useNewPostsCount(tab: FeedTab, asOf: ISODateString | undefined, enabled: boolean) {
  const path = tab === 'qa' ? 'questions' : tab;
  const query = useFeatureQuery<number>({
    feature: 'feed',
    key: ['new-count', tab, asOf],
    mock: () => 0,
    fetch: async (signal) =>
      (
        await api.get<{ count: number }>(`/feed/${path}/new-count`, {
          query: { since: asOf },
          signal,
        })
      ).count,
    enabled: enabled && Boolean(asOf),
    persist: false,
    staleTime: NEW_POSTS_POLL_MS,
    refetchInterval: NEW_POSTS_POLL_MS,
  });
  return query.data ?? 0;
}

/** PUT /posts/:id/like to like, DELETE to unlike. Both idempotent; respond 204. */
export function useLikePostMutation() {
  return useMutation({
    mutationFn: ({ postId, liked }: { postId: string; liked: boolean }) =>
      liked
        ? api.put<void>(`/posts/${encodeURIComponent(postId)}/like`)
        : api.delete<void>(`/posts/${encodeURIComponent(postId)}/like`),
  });
}
