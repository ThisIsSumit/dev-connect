import { create } from 'zustand';

import type { Comment, Post } from '@/lib/types';

/**
 * Comments being sent from this device, shown at the end of their thread until the API answers,
 * and comment counts raised by them, so cards everywhere show the new count at once.
 */
type CommentState = {
  /** By post id, oldest first. */
  sending: Readonly<Record<string, readonly Comment[]>>;
  /**
   * At least this many comments, by post id. A floor rather than a +1, so a list reloaded with
   * the new comment already counted doesn't count it twice.
   */
  minCounts: Readonly<Record<string, number>>;
  add: (post: Post, comment: Comment) => void;
  /** Takes a comment off the sending list; `failed` also lowers the count again. */
  settle: (postId: string, commentId: string, failed: boolean) => void;
};

export const useCommentStore = create<CommentState>()((set) => ({
  sending: {},
  minCounts: {},
  add: (post, comment) =>
    set((s) => ({
      sending: { ...s.sending, [post.id]: [...(s.sending[post.id] ?? []), comment] },
      minCounts: {
        ...s.minCounts,
        [post.id]: Math.max(s.minCounts[post.id] ?? 0, post.stats.comments) + 1,
      },
    })),
  settle: (postId, commentId, failed) =>
    set((s) => ({
      sending: {
        ...s.sending,
        [postId]: (s.sending[postId] ?? []).filter((c) => c.id !== commentId),
      },
      minCounts: failed
        ? { ...s.minCounts, [postId]: Math.max(0, (s.minCounts[postId] ?? 1) - 1) }
        : s.minCounts,
    })),
}));

/** The post with its comment count raised to include comments sent from here. */
export function applyCommentCount(post: Post, minCounts: CommentState['minCounts']): Post {
  const min = minCounts[post.id];
  if (min === undefined || min <= post.stats.comments) return post;
  return { ...post, stats: { ...post.stats, comments: min } };
}
