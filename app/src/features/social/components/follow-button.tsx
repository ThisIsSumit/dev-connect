import { Button, type ButtonSize } from '@/components/ui';
import { useIsFollowing } from '@/lib/stores/follow';
import type { User } from '@/lib/types';

import { useToggleFollow } from '../api/follow';

export type FollowButtonProps = {
  user: User;
  size?: ButtonSize;
  /** They follow you, so the button reads "Follow back" until you do. */
  followsMe?: boolean;
};

/** Follow (primary) / Following (outline) toggle. Saves to the API when social is live. */
export function FollowButton({ user, size = 'sm', followsMe = false }: FollowButtonProps) {
  const following = useIsFollowing(user);
  const toggle = useToggleFollow(user);
  const follow = followsMe ? 'Follow back' : 'Follow';
  return (
    <Button
      label={following ? 'Following' : follow}
      variant={following ? 'outline' : 'primary'}
      size={size}
      accessibilityLabel={following ? `Unfollow ${user.name}` : `${follow} ${user.name}`}
      accessibilityState={{ selected: following }}
      onPress={toggle}
    />
  );
}
