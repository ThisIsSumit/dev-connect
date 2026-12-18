import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Button, IconButton, Text } from '@/components/ui';
import { useProfileEdits } from '@/lib/stores/profile-edits';
import { borderWidth, colors, radii, spacing } from '@/theme';

/**
 * Shown on your own profile when an Edit profile save failed (the profile has already gone back
 * to what's saved). "Edit again" reopens the form with what was typed.
 */
export function SaveFailedBanner() {
  const failed = useProfileEdits((s) => s.failed);
  const dismiss = useProfileEdits((s) => s.dismissFailure);
  if (!failed) return null;
  return (
    <View style={styles.root} role="alert">
      <View style={styles.text}>
        <Text variant="name">Your profile changes weren&apos;t saved</Text>
        <Text variant="caption" color="muted">
          {failed.message}
        </Text>
      </View>
      <Button
        label="Edit again"
        variant="secondary"
        size="sm"
        onPress={() => router.push('/edit-profile')}
      />
      <IconButton icon={X} iconSize="sm" accessibilityLabel="Dismiss" onPress={dismiss} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    marginTop: spacing[3],
    paddingLeft: spacing[3],
    paddingVertical: spacing[1],
    borderRadius: radii.card,
    borderWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  text: { flex: 1, gap: spacing[0.5], paddingVertical: spacing[2] },
});
