import { USE_MOCKS } from '@/lib/api';
import { useFollowStore } from '@/lib/stores/follow';
import type { User } from '@/lib/types';

import { useFollowMutation } from '../api/follow';

/** Follow/unfollow at once; with social live, save it and revert if the request fails. */
export function useToggleFollow() {
  const overrides = useFollowStore((s) => s.overrides);
  const setFollowing = useFollowStore((s) => s.setFollowing);
  const { mutate } = useFollowMutation();

  return (user: User) => {
    const following = !(overrides[user.id] ?? Boolean(user.isFollowing));
    setFollowing(user.id, following);
    if (USE_MOCKS.social) return;
    mutate(
      { handle: user.handle, following },
      { onError: () => setFollowing(user.id, !following) },
    );
  };
}
