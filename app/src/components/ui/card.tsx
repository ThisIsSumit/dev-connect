import type { ReactNode } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { borderWidth, colors, opacity, radii, spacing } from '@/theme';

export type CardProps = {
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** Surface container with a 1px border and card radius. Pressable when `onPress` is given. */
export function Card({ children, onPress, accessibilityLabel, style }: CardProps) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.root, pressed && { opacity: opacity.pressed }, style]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing[2],
    padding: spacing[4],
    borderWidth,
    borderColor: colors.border,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
});
