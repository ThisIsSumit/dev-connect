import { USE_MOCKS } from '@/lib/api';
import { applyLike, isLiked, useLikeStore } from '@/lib/stores/likes';
import type { Post } from '@/lib/types';

import { useLikePostMutation } from '../api/feed';

/**
 * Like state for post lists. `apply` returns the post with the viewer's like and count adjusted;
 * `toggle` flips it at once and, with the feed live, saves it, reverting if the request fails.
 */
export function useLikes() {
  const overrides = useLikeStore((s) => s.overrides);
  const setLiked = useLikeStore((s) => s.setLiked);
  const { mutate } = useLikePostMutation();

  const toggle = (post: Post) => {
    const liked = !isLiked(post, overrides);
    setLiked(post.id, liked);
    if (USE_MOCKS.feed) return;
    mutate({ postId: post.id, liked }, { onError: () => setLiked(post.id, !liked) });
  };

  return { apply: (post: Post) => applyLike(post, overrides), toggle };
}
