import type { ComponentType } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import {
  borderWidth,
  buttonSizes,
  colors,
  icon as iconTokens,
  opacity,
  radii,
  touchTarget,
  type ColorToken,
} from '@/theme';

import { Text } from './text';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost';
export type ButtonSize = keyof typeof buttonSizes;
/** A lucide icon, or anything drawn with the same props (e.g. the GitHub mark). */
export type ButtonIcon = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

const LABEL_VARIANT = { sm: 'labelSm', md: 'label', lg: 'labelLg' } as const;

export type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Optional leading icon. */
  icon?: ButtonIcon;
  /** Replaces the icon with a spinner and disables presses. */
  loading?: boolean;
  /** Stretches to the parent's width instead of hugging the label. */
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
};

const variantStyles: Record<
  ButtonVariant,
  { fill: ColorToken | null; border: ColorToken | null; content: ColorToken }
> = {
  primary: { fill: 'accent', border: null, content: 'bg' },
  /** Outline with full-strength text: the profile's Message / Edit profile. */
  secondary: { fill: null, border: 'border', content: 'text' },
  outline: { fill: null, border: 'border', content: 'textSoft' },
  ghost: { fill: null, border: null, content: 'textSoft' },
};

export function Button({
  label,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  loading = false,
  fullWidth = false,
  disabled,
  style,
  ...rest
}: ButtonProps) {
  const v = variantStyles[variant];
  const s = buttonSizes[size];
  const isDisabled = Boolean(disabled) || loading;
  const contentColor = colors[v.content];
  const slop = Math.max(0, (touchTarget - s.height) / 2);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      hitSlop={{ top: slop, bottom: slop }}
      disabled={isDisabled}
      {...rest}
      style={({ pressed }) => [
        styles.base,
        {
          height: s.height,
          paddingHorizontal: s.paddingHorizontal,
          gap: s.gap,
          backgroundColor: v.fill ? colors[v.fill] : 'transparent',
        },
        v.border && { borderWidth, borderColor: colors[v.border] },
        fullWidth ? styles.fullWidth : styles.hug,
        pressed && { opacity: opacity.pressed },
        isDisabled && { opacity: opacity.disabled },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={contentColor} />
      ) : (
        Icon && <Icon size={s.iconSize} strokeWidth={iconTokens.strokeWidth} color={contentColor} />
      )}
      <Text variant={LABEL_VARIANT[size]} color={v.content} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.full,
  },
  hug: { alignSelf: 'flex-start' },
  fullWidth: { alignSelf: 'stretch' },
});
