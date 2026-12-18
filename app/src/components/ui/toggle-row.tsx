import { Platform, Pressable, StyleSheet, Switch, View } from 'react-native';

import { Text } from './text';
import { borderWidth, colors, opacity, radii, spacing } from '@/theme';

/** react-native-web's thumb is teal when on unless told otherwise; its prop isn't in RN's types. */
const WEB_SWITCH_PROPS = Platform.OS === 'web' ? ({ activeThumbColor: colors.text } as object) : {};

export type ToggleRowProps = {
  title: string;
  description: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
};

/**
 * A card-shaped setting with a switch. The whole card is the control (one 44pt+ target, one
 * screen-reader stop); the Switch only shows the state.
 */
export function ToggleRow({ title, description, value, onValueChange }: ToggleRowProps) {
  return (
    <Pressable
      role="switch"
      aria-checked={value}
      accessibilityLabel={title}
      accessibilityHint={description}
      onPress={() => onValueChange(!value)}
      style={({ pressed }) => [styles.card, pressed && { opacity: opacity.pressed }]}
    >
      <View style={styles.text}>
        <Text variant="rowTitle">{title}</Text>
        <Text variant="caption" color="muted">
          {description}
        </Text>
      </View>
      {/* Not touchable itself: on web a click would reach both it and the card. */}
      <View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
        <Switch
          value={value}
          accessible={false}
          trackColor={{ false: colors.border, true: colors.accent }}
          thumbColor={colors.text}
          ios_backgroundColor={colors.border}
          {...WEB_SWITCH_PROPS}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    padding: spacing[4],
    borderRadius: radii.card,
    borderWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  text: { flex: 1, gap: spacing[1] },
});
