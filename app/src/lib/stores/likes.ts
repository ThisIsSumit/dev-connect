import { create } from 'zustand';

import type { Post } from '@/lib/types';

/**
 * Likes toggled on this device, applied on top of whatever the feed or a profile loaded, so the heart
 * responds instantly and agrees across screens. With the API live, the request is sent too and the
 * override is reverted if it fails (see features/feed/hooks/use-likes.ts).
 */
type LikeState = {
  overrides: Readonly<Record<string, boolean>>;
  setLiked: (postId: string, liked: boolean) => void;
};

export const useLikeStore = create<LikeState>()((set) => ({
  overrides: {},
  setLiked: (postId, liked) => set((s) => ({ overrides: { ...s.overrides, [postId]: liked } })),
}));

export function isLiked(post: Post, overrides: LikeState['overrides']): boolean {
  return overrides[post.id] ?? Boolean(post.viewer?.liked);
}

/** The post with the viewer's like and the like count adjusted for a local toggle. */
export function applyLike(post: Post, overrides: LikeState['overrides']): Post {
  const original = Boolean(post.viewer?.liked);
  const liked = isLiked(post, overrides);
  if (liked === original) return post;
  return {
    ...post,
    viewer: { ...post.viewer, liked },
    stats: { ...post.stats, likes: post.stats.likes + (liked ? 1 : -1) },
  };
}
