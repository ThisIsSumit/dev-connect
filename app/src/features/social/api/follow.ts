import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query';

import { showToast } from '@/components/ui';
import { api, errorMessage, featureKey, useFeatureInfiniteQuery, USE_MOCKS } from '@/lib/api';
import { isFollowing, useFollowStore } from '@/lib/stores/follow';
import type { Page, User } from '@/lib/types';
import { mockFollowers, mockFollowing } from '@/mocks';

import { currentUserQueryOptions } from '../../profile/api/profile';

const enc = encodeURIComponent;

/** The API's ids are uuids. Mock people (Discover, while it's mocked) don't exist there. */
const isApiUser = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

// ── Follow and unfollow ──────────────────────────────────────────────────────

/** Your own "N following", on the Profile tab and on your profile opened by handle. */
function adjustMyFollowing(queryClient: QueryClient, delta: number) {
  const meKey = currentUserQueryOptions().queryKey;
  const update = <T extends User | null | undefined>(user: T): T =>
    user
      ? {
          ...user,
          stats: { ...user.stats, following: Math.max(0, user.stats.following + delta) },
        }
      : user;
  const handle = queryClient.getQueryData(meKey)?.handle;
  queryClient.setQueryData(meKey, update);
  if (handle) {
    queryClient.setQueryData<User | null>(featureKey('profile', 'user', handle), update);
  }
}

/** What depends on who you follow, once the change is saved (or, mocked, made). */
function refreshAfterFollow(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: featureKey('feed', 'posts', 'following') });
  // Not while they're on screen: someone you just unfollowed keeps their row, so you can undo it.
  for (const queryKey of [featureKey('social'), featureKey('discover')]) {
    void queryClient.invalidateQueries({ queryKey, refetchType: 'none' });
  }
}

/**
 * Follow or unfollow `user`: the button, their follower count and your following count change at
 * once. With social live, POST /users/:id/follow follows and DELETE unfollows (both idempotent,
 * `{ following, followers }`); if that fails everything goes back and a toast says why.
 */
export function useToggleFollow(user: User) {
  const queryClient = useQueryClient();
  const mutationKey = ['follow', user.id];
  /** False while later taps on the same person are still queued: those decide what shows. */
  const isLast = () => queryClient.isMutating({ mutationKey }) === 1;

  // Callbacks here, not in mutate(): those only run for the latest call, and not after unmount.
  const { mutate } = useMutation({
    mutationKey,
    // Quick taps on one person are sent one after another, so the last one wins on the server too.
    scope: { id: `follow-${user.id}` },
    mutationFn: (following: boolean) => {
      const path = `/users/${enc(user.id)}/follow`;
      return following ? api.post<FollowState>(path) : api.delete<FollowState>(path);
    },
    onSuccess: (_state, following) => {
      useFollowStore.getState().confirm(user.id, following);
    },
    onError: (error) => {
      if (!isLast()) return;
      const before = isFollowing(user);
      useFollowStore.getState().revert(user.id);
      const after = isFollowing(user);
      if (before !== after) adjustMyFollowing(queryClient, after ? 1 : -1);
      showToast(errorMessage(error));
    },
    onSettled: () => {
      if (!isLast()) return;
      refreshAfterFollow(queryClient);
      void queryClient.invalidateQueries({ queryKey: currentUserQueryOptions().queryKey });
      void queryClient.invalidateQueries({ queryKey: featureKey('profile', 'user') });
    },
  });

  return () => {
    const following = !isFollowing(user);
    useFollowStore.getState().setFollowing(user.id, following);
    const saves = !USE_MOCKS.social && isApiUser(user.id);
    // A follow that stays on the device mustn't change the count on a real profile.
    if (saves || USE_MOCKS.profile) adjustMyFollowing(queryClient, following ? 1 : -1);
    if (saves) mutate(following);
    else refreshAfterFollow(queryClient);
  };
}

/** Whether you now follow them, and their follower count. */
type FollowState = { following: boolean; followers: number };

// ── Lists ────────────────────────────────────────────────────────────────────

export type FollowList = 'followers' | 'following';

/** GET /users/:handle/followers | /following?cursor= → Page<User>, most recent first. */
export function useFollowList(handle: string, list: FollowList) {
  const queryClient = useQueryClient();
  return useFeatureInfiniteQuery<User>({
    feature: 'social',
    key: [list, handle],
    mock: () => {
      const me = queryClient.getQueryData(currentUserQueryOptions().queryKey);
      return (list === 'followers' ? mockFollowers : mockFollowing)(handle, me, isFollowing);
    },
    fetch: (cursor, signal) =>
      api.get<Page<User>>(`/users/${enc(handle)}/${list}`, {
        query: { cursor: cursor ?? undefined },
        signal,
      }),
  });
}
