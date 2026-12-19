import { useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';

import { HeaderBar, QueryState, Screen, Text } from '@/components/ui';
import { spacing } from '@/theme';

import { useCurrentUser, useUser } from '../api/profile';
import { ProfileView } from '../components/profile-view';

/** user/[handle]: anyone's profile, including your own when you follow a link to it. */
export default function UserScreen() {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  const query = useUser(handle);
  const me = useCurrentUser().data;
  const user = query.data;

  if (user === undefined) {
    return (
      <Screen>
        <HeaderBar title="Profile" />
        <QueryState
          status={query.status === 'error' ? 'error' : 'pending'}
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      </Screen>
    );
  }

  if (user === null) {
    return (
      <Screen>
        <HeaderBar title="Profile" />
        <Text variant="body" color="muted" align="center" style={styles.missing}>
          No user with handle @{handle}.
        </Text>
      </Screen>
    );
  }

  // Your own copy has edits that are still saving.
  const isMe = user.id === me?.id;
  return <ProfileView user={isMe ? me : user} isMe={isMe} asStackScreen />;
}

const styles = StyleSheet.create({
  missing: { paddingVertical: spacing[12], paddingHorizontal: spacing[6] },
});
