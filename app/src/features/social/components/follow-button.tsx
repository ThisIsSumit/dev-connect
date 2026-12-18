import { Button, type ButtonSize } from '@/components/ui';
import { useIsFollowing } from '@/lib/stores/follow';
import type { User } from '@/lib/types';

import { useToggleFollow } from '../hooks/use-toggle-follow';

export type FollowButtonProps = {
  user: User;
  size?: ButtonSize;
};

/** Follow (primary) / Following (outline) toggle. Saves to the API when social is live. */
export function FollowButton({ user, size = 'sm' }: FollowButtonProps) {
  const following = useIsFollowing(user);
  const toggle = useToggleFollow();
  return (
    <Button
      label={following ? 'Following' : 'Follow'}
      variant={following ? 'outline' : 'primary'}
      size={size}
      accessibilityLabel={following ? `Unfollow ${user.name}` : `Follow ${user.name}`}
      accessibilityState={{ selected: following }}
      onPress={() => toggle(user)}
    />
  );
}
