import { create } from 'zustand';

import type { User } from '@/lib/types';

/**
 * Follows toggled on this device, applied on top of loaded profiles, so every Follow button and
 * follower count agrees at once. With the API live, features/social also sends the request, and
 * reverts to what the server last confirmed if it fails.
 */
type FollowState = {
  overrides: Readonly<Record<string, boolean>>;
  /** What the server last confirmed, by user id. Nothing here: the loaded profile is right. */
  confirmed: Readonly<Record<string, boolean>>;
  setFollowing: (userId: string, following: boolean) => void;
  /** The server saved it. Shown too, unless a later tap already changed it. */
  confirm: (userId: string, following: boolean) => void;
  /** Back to the last confirmed state, or to the loaded profile. */
  revert: (userId: string) => void;
  /** Another account signed in: its follows are not this one's. */
  reset: () => void;
};

export const useFollowStore = create<FollowState>()((set) => ({
  overrides: {},
  confirmed: {},
  setFollowing: (userId, following) =>
    set((s) => ({ overrides: { ...s.overrides, [userId]: following } })),
  confirm: (userId, following) =>
    set((s) => ({
      confirmed: { ...s.confirmed, [userId]: following },
      overrides: { [userId]: following, ...s.overrides },
    })),
  revert: (userId) =>
    set((s) => {
      const { [userId]: _reverted, ...overrides } = s.overrides;
      const confirmed = s.confirmed[userId];
      return {
        overrides: confirmed === undefined ? overrides : { ...overrides, [userId]: confirmed },
      };
    }),
  reset: () => set({ overrides: {}, confirmed: {} }),
}));

/** Outside a component: whether the signed-in user follows them right now. */
export function isFollowing(user: User): boolean {
  return useFollowStore.getState().overrides[user.id] ?? Boolean(user.isFollowing);
}

export function useIsFollowing(user: User): boolean {
  return useFollowStore((s) => s.overrides[user.id] ?? Boolean(user.isFollowing));
}

/** Follower count adjusted for a local follow/unfollow. */
export function useFollowerCount(user: User): number {
  const following = useIsFollowing(user);
  const original = Boolean(user.isFollowing);
  const delta = following === original ? 0 : following ? 1 : -1;
  return Math.max(0, user.stats.followers + delta);
}
