import type { LucideIcon } from 'lucide-react-native';
import {
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import {
  badgeSizes,
  borderWidth,
  colors,
  icon as iconTokens,
  opacity,
  radii,
  spacing,
  touchTarget,
  type ColorToken,
} from '@/theme';

import { Text } from './text';

export type IconButtonProps = Omit<PressableProps, 'children' | 'style' | 'accessibilityLabel'> & {
  icon: LucideIcon;
  /** Required: icon-only buttons have no visible text for screen readers. */
  accessibilityLabel: string;
  /** Active icons use `activeColor`; inactive ones use `color` (muted by default). */
  active?: boolean;
  activeColor?: ColorToken;
  color?: ColorToken;
  /** Fill the icon's shape with its colour (e.g. the active home tab). */
  filled?: boolean;
  iconSize?: keyof typeof iconTokens.size;
  /** `'dot'` for a plain indicator, or a count (hidden at 0, shown as 99+ above 99). */
  badge?: 'dot' | number;
  badgeColor?: ColorToken;
  /** Colour behind the button; the badge's border uses it to look cut out. */
  backgroundColor?: ColorToken;
  style?: StyleProp<ViewStyle>;
};

const MAX_COUNT = 99;
/** How far the count badge's centre sits inside the icon's top-right corner. */
const COUNT_INSET = 2;

export function IconButton({
  icon: Icon,
  accessibilityLabel,
  active = false,
  activeColor = 'accent',
  color = 'muted',
  filled = false,
  iconSize = 'md',
  badge,
  badgeColor = 'accent',
  backgroundColor = 'bg',
  disabled,
  style,
  ...rest
}: IconButtonProps) {
  const size = iconTokens.size[iconSize];
  // Distance from the button's edge to the icon's edge; the badge sits on the icon's top-right corner.
  const iconInset = (touchTarget - size) / 2;
  const iconColor = colors[active ? activeColor : color];
  const showCount = typeof badge === 'number' && badge > 0;
  const showDot = badge === 'dot';
  const countText = showCount ? (badge > MAX_COUNT ? `${MAX_COUNT}+` : String(badge)) : '';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: Boolean(disabled), selected: active }}
      accessibilityValue={
        showCount ? { text: `${countText} new` } : showDot ? { text: 'new' } : undefined
      }
      disabled={disabled}
      {...rest}
      style={({ pressed }) => [
        styles.base,
        pressed && { opacity: opacity.pressed },
        disabled && { opacity: opacity.disabled },
        style,
      ]}
    >
      <Icon
        size={size}
        strokeWidth={iconTokens.strokeWidth}
        color={iconColor}
        fill={filled ? iconColor : 'none'}
      />
      {showDot && (
        <View
          style={[
            styles.dot,
            {
              // Inside the icon's top-right corner, as in design/feed.png.
              top: iconInset,
              right: iconInset,
              backgroundColor: colors[badgeColor],
            },
          ]}
        />
      )}
      {showCount && (
        <View
          style={[
            styles.count,
            {
              // Centred just inside the icon's top-right corner (design/feed.png tab bar).
              top: iconInset + COUNT_INSET - badgeSizes.count / 2,
              left: touchTarget - iconInset - COUNT_INSET - badgeSizes.count / 2,
              backgroundColor: colors[badgeColor],
              borderColor: colors[backgroundColor],
            },
          ]}
        >
          <Text variant="badge" color="bg" allowFontScaling={false}>
            {countText}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    width: touchTarget,
    height: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    width: badgeSizes.dot,
    height: badgeSizes.dot,
    borderRadius: badgeSizes.dotRadius,
  },
  count: {
    position: 'absolute',
    minWidth: badgeSizes.count,
    height: badgeSizes.count,
    paddingHorizontal: spacing[1],
    borderRadius: radii.full,
    borderWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
