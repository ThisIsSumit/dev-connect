import { useId } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';

import { profile, surfaceColors } from '@/theme';

export type DottedBackgroundProps = {
  /** Fill behind the dots. Defaults to the profile cover colour. */
  background?: string;
  dotColor?: string;
  /** Shifts the grid down, so it lines up from a point below the top (e.g. under the status bar). */
  offsetY?: number;
  style?: StyleProp<ViewStyle>;
};

/** A dot-grid fill (profile cover). Decorative: hidden from screen readers. */
export function DottedBackground({
  background = surfaceColors.cover,
  dotColor = surfaceColors.coverDot,
  offsetY = 0,
  style,
}: DottedBackgroundProps) {
  const { dotSpacing, dotSize } = profile;
  // Ids are shared by the whole page on web: with a fixed one, a hidden screen's dots would be used.
  const id = `dots${useId().replace(/\W/g, '')}`;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.root, { backgroundColor: background }, style]}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern
            id={id}
            y={offsetY % dotSpacing}
            width={dotSpacing}
            height={dotSpacing}
            patternUnits="userSpaceOnUse"
          >
            <Circle cx={dotSpacing / 2} cy={dotSpacing / 2} r={dotSize / 2} fill={dotColor} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden' },
});
