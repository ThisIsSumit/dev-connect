import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { opacity, spacing, touchTarget, typography } from '@/theme';

/** Under a message that couldn't be sent: "Not sent", Retry and Delete. */
export function UnsentRow({ onRetry, onDiscard }: { onRetry: () => void; onDiscard: () => void }) {
  return (
    <View style={styles.root} accessibilityLiveRegion="polite">
      <Text variant="small" color="muted">
        Not sent
      </Text>
      <Action label="Retry" hint="Sends the message again" accent onPress={onRetry} />
      <Action label="Delete" hint="Removes the unsent message" onPress={onDiscard} />
    </View>
  );
}

function Action({
  label,
  hint,
  accent = false,
  onPress,
}: {
  label: string;
  hint: string;
  accent?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      hitSlop={SLOP}
      onPress={onPress}
      style={({ pressed }) => pressed && { opacity: opacity.pressed }}
    >
      <Text variant="small" color={accent ? 'accent' : 'textSoft'}>
        {label}
      </Text>
    </Pressable>
  );
}

const SLOP = {
  top: (touchTarget - typography.small.lineHeight) / 2,
  bottom: (touchTarget - typography.small.lineHeight) / 2,
  // Half the space between the two, so they don't overlap.
  left: spacing[2],
  right: spacing[2],
};

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing[4],
    paddingTop: spacing[1.5],
    paddingRight: spacing[1],
  },
});
