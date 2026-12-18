import { useMutation } from '@tanstack/react-query';

import { api, useFeatureInfiniteQuery } from '@/lib/api';
import type { Page, Post } from '@/lib/types';
import { posts } from '@/mocks';

export type FeedTab = 'for-you' | 'following' | 'qa';

const MOCK_FILTERS: Record<FeedTab, (post: Post) => boolean> = {
  'for-you': () => true,
  following: (post) => Boolean(post.author.isFollowing),
  qa: (post) => post.kind === 'question',
};

/** GET /feed?tab=&cursor= → Page<Post>, newest first. */
export function useFeed(tab: FeedTab) {
  return useFeatureInfiniteQuery<Post>({
    feature: 'feed',
    key: ['posts', tab],
    mock: () => posts.filter(MOCK_FILTERS[tab]),
    fetch: (cursor, signal) => api.get<Page<Post>>('/feed', { query: { tab, cursor }, signal }),
  });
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
