import { create } from 'zustand';

import type { User } from '@/lib/types';

/**
 * Follows toggled on this device, applied on top of loaded profiles. Shared by Discover and profiles.
 * With the API live, features/social/hooks/use-toggle-follow.ts also sends the request and reverts
 * the override if it fails.
 */
type FollowState = {
  overrides: Readonly<Record<string, boolean>>;
  setFollowing: (userId: string, following: boolean) => void;
  /** Another account signed in: its follows are not this one's. */
  reset: () => void;
};

export const useFollowStore = create<FollowState>()((set) => ({
  overrides: {},
  setFollowing: (userId, following) =>
    set((s) => ({ overrides: { ...s.overrides, [userId]: following } })),
  reset: () => set({ overrides: {} }),
}));

export function useIsFollowing(user: User): boolean {
  return useFollowStore((s) => s.overrides[user.id] ?? Boolean(user.isFollowing));
}

/** Follower count adjusted for a local follow/unfollow. */
export function useFollowerCount(user: User): number {
  const following = useIsFollowing(user);
  const original = Boolean(user.isFollowing);
  return user.stats.followers + (following === original ? 0 : following ? 1 : -1);
}
