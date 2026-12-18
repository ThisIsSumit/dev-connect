import { QueryState, Screen } from '@/components/ui';

import { useCurrentUser } from '../api/profile';
import { ProfileView } from '../components/profile-view';

/** The Profile tab: the signed-in user. */
export default function ProfileScreen() {
  const me = useCurrentUser();
  if (!me.data) {
    return (
      <Screen edges={['top', 'left', 'right']}>
        <QueryState
          status={me.status === 'error' ? 'error' : 'pending'}
          error={me.error}
          onRetry={() => void me.refetch()}
        />
      </Screen>
    );
  }
  return <ProfileView user={me.data} isMe asStackScreen={false} />;
}
