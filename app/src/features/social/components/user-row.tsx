import { router } from 'expo-router';

import { ListRow } from '@/components/ui';
import type { User } from '@/lib/types';

import { FollowButton } from './follow-button';

export type UserRowProps = {
  user: User;
  /** Your own row has no Follow button. */
  isMe?: boolean;
  /** Called as their profile opens. */
  onOpen?: () => void;
};

/** A person with their handle, top skills and a Follow button. Opens their profile. */
export function UserRow({ user, isMe = false, onOpen }: UserRowProps) {
  return (
    <ListRow
      avatar={{ name: user.name, uri: user.avatarUrl }}
      avatarSize={44}
      title={user.name}
      titleVariant="rowTitle"
      handle={user.handle}
      subtitle={user.skills.slice(0, 2).join(', ')}
      subtitleLines={2}
      onPress={() => {
        onOpen?.();
        router.push({ pathname: '/user/[handle]', params: { handle: user.handle } });
      }}
      right={isMe ? null : <FollowButton user={user} />}
    />
  );
}
