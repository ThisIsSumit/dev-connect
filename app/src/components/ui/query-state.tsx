import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { errorMessage } from '@/lib/api/errors';
import { colors, spacing } from '@/theme';

import { Button } from './button';
import { Text } from './text';

export type QueryStateProps = {
  /** From the query: `pending` shows a spinner, `error` a message with a retry button. */
  status: 'pending' | 'error';
  error?: unknown;
  onRetry?: () => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * Loading and error placeholder for data from the API. Mocked features never show it: their data
 * is there on first render.
 */
export function QueryState({ status, error, onRetry, style }: QueryStateProps) {
  if (status === 'pending') {
    return (
      <View
        style={[styles.box, style]}
        accessibilityRole="progressbar"
        accessibilityLabel="Loading"
      >
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  return (
    <View style={[styles.box, style]} accessibilityLiveRegion="polite">
      <Text variant="body" color="muted" align="center">
        {errorMessage(error)}
      </Text>
      {onRetry ? (
        // Button hugs its label with alignSelf: flex-start; the wrapper lets the box centre it.
        <View>
          <Button label="Try again" variant="outline" size="sm" onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    gap: spacing[4],
    paddingVertical: spacing[12],
    paddingHorizontal: spacing[6],
  },
});
