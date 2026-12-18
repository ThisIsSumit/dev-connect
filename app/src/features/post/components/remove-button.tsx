import { X } from 'lucide-react-native';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { colors, icon, opacity, postComposer, radii, surfaceColors, touchTarget } from '@/theme';

const SLOP = (touchTarget - postComposer.removeButtonSize) / 2;

/** Round X over an attachment, on the translucent cover-button background. */
export function RemoveButton({
  accessibilityLabel,
  onPress,
  style,
}: {
  accessibilityLabel: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={SLOP}
      onPress={onPress}
      style={({ pressed }) => [styles.root, pressed && { opacity: opacity.pressed }, style]}
    >
      <X size={icon.size.xsm} strokeWidth={icon.strokeWidth} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    width: postComposer.removeButtonSize,
    height: postComposer.removeButtonSize,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: surfaceColors.coverButton,
  },
});
