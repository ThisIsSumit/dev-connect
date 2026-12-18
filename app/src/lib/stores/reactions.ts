import { create } from 'zustand';

import type { Post } from '@/lib/types';

export type Reaction = 'like' | 'repost' | 'bookmark';

type Overrides = Readonly<Record<string, boolean>>;

/**
 * Likes, reposts and bookmarks toggled on this device, applied on top of whatever a list loaded, so
 * the buttons respond instantly and agree across screens. With the API live the request is sent
 * too, and the override is reverted if it fails (features/post/hooks/use-post-actions.ts).
 */
type ReactionState = {
  overrides: Readonly<Record<Reaction, Overrides>>;
  set: (reaction: Reaction, postId: string, active: boolean) => void;
  /** Another account signed in: its likes are not this one's. */
  reset: () => void;
};

const NONE: ReactionState['overrides'] = { like: {}, repost: {}, bookmark: {} };

export const useReactionStore = create<ReactionState>()((set) => ({
  overrides: NONE,
  reset: () => set({ overrides: NONE }),
  set: (reaction, postId, active) =>
    set((s) => ({
      overrides: { ...s.overrides, [reaction]: { ...s.overrides[reaction], [postId]: active } },
    })),
}));

const VIEWER_FIELD = { like: 'liked', repost: 'reposted', bookmark: 'bookmarked' } as const;
const STAT = { like: 'likes', repost: 'reposts', bookmark: 'bookmarks' } as const;

/** Whether the viewer has the reaction on, counting local toggles. */
export function isActive(
  post: Post,
  reaction: Reaction,
  overrides: ReactionState['overrides'],
): boolean {
  return overrides[reaction][post.id] ?? Boolean(post.viewer?.[VIEWER_FIELD[reaction]]);
}

/** The post with the viewer's state and the counts adjusted for local toggles. */
export function applyReactions(post: Post, overrides: ReactionState['overrides']): Post {
  let result = post;
  for (const reaction of ['like', 'repost', 'bookmark'] as const) {
    const original = Boolean(post.viewer?.[VIEWER_FIELD[reaction]]);
    const active = isActive(post, reaction, overrides);
    if (active === original) continue;
    const stat = STAT[reaction];
    result = {
      ...result,
      viewer: { ...result.viewer, [VIEWER_FIELD[reaction]]: active },
      stats: { ...result.stats, [stat]: Math.max(0, result.stats[stat] + (active ? 1 : -1)) },
    };
  }
  return result;
}
