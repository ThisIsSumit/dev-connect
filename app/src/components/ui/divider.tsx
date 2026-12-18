import { View, type StyleProp, type ViewStyle } from 'react-native';

import { borderWidth, colors, spacing, type SpacingToken } from '@/theme';

export type DividerProps = {
  /** Vertical dividers stretch to the row's height. */
  vertical?: boolean;
  /** Space before the line starts: left inset when horizontal, top inset when vertical. */
  inset?: SpacingToken;
  /** Space on both sides of the line, across its axis. */
  spacing?: SpacingToken;
  color?: 'divider' | 'border';
  style?: StyleProp<ViewStyle>;
};

export function Divider({
  vertical = false,
  inset = 0,
  spacing: gap = 0,
  color = 'divider',
  style,
}: DividerProps) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        { backgroundColor: colors[color] },
        vertical
          ? {
              width: borderWidth,
              alignSelf: 'stretch',
              marginTop: spacing[inset],
              marginHorizontal: spacing[gap],
            }
          : {
              height: borderWidth,
              alignSelf: 'stretch',
              marginLeft: spacing[inset],
              marginVertical: spacing[gap],
            },
        style,
      ]}
    />
  );
}
