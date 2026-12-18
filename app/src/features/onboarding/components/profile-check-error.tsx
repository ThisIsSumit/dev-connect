import { StyleSheet, View } from 'react-native';

import { QueryState, Screen } from '@/components/ui';
import { signOut } from '@/lib/auth';
import { spacing } from '@/theme';

import { TextLink } from '../../auth/components/text-link';

/** Shown instead of the app when the profile check failed and nothing is cached (e.g. offline). */
export function ProfileCheckError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <Screen>
      <View style={styles.center}>
        <QueryState status="error" error={error} onRetry={onRetry} />
        <TextLink label="Sign out" onPress={() => void signOut()} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing[4] },
});
