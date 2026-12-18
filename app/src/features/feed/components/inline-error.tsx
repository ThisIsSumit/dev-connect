import { StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components/ui';
import { spacing } from '@/theme';

export type InlineErrorProps = {
  message: string;
  onRetry: () => void;
};

/** A one-line failure inside a list (loading more, refreshing) that keeps what's already shown. */
export function InlineError({ message, onRetry }: InlineErrorProps) {
  return (
    <View style={styles.row} accessibilityLiveRegion="polite">
      <Text variant="caption" color="muted" style={styles.message}>
        {message}
      </Text>
      <Button label="Retry" variant="outline" size="sm" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  message: { flex: 1 },
});
