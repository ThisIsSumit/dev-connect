import { Pressable, type StyleProp, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui';
import { opacity, spacing, touchTarget, typography } from '@/theme';

const SLOP = {
  top: (touchTarget - typography.caption.lineHeight) / 2,
  bottom: (touchTarget - typography.caption.lineHeight) / 2,
  left: spacing[2],
  right: spacing[2],
};

/** Accent 13pt text button. Its touch target reaches 44pt without taking 44pt of layout. */
export function TextLink({
  label,
  onPress,
  style,
}: {
  label: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={SLOP}
      style={({ pressed }) => [style, pressed && { opacity: opacity.pressed }]}
    >
      <Text variant="caption" color="accent">
        {label}
      </Text>
    </Pressable>
  );
}
