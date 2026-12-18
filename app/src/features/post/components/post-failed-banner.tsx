import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Button, IconButton, Text } from '@/components/ui';
import { borderWidth, colors, radii, spacing } from '@/theme';

import { useFailedPost } from '../draft-store';

/**
 * Shown above the feed when a post didn't send (it's already gone from the list). "Edit" reopens
 * the composer with it, so nothing has to be typed again.
 */
export function PostFailedBanner() {
  const failed = useFailedPost((s) => s.failed);
  const clear = useFailedPost((s) => s.clear);
  if (!failed) return null;
  return (
    <View style={styles.root} role="alert">
      <View style={styles.text}>
        <Text variant="name">Your post wasn&apos;t posted</Text>
        <Text variant="caption" color="muted">
          {failed.message}
        </Text>
      </View>
      <Button label="Edit" variant="secondary" size="sm" onPress={() => router.push('/post/new')} />
      <IconButton icon={X} iconSize="sm" accessibilityLabel="Discard post" onPress={clear} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    marginHorizontal: spacing[4],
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
