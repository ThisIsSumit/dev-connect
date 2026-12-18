import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { colors, typography, type ColorToken, type TypographyVariant } from '@/theme';

export type TextProps = RNTextProps & {
  /** Type style from the scale in tokens.ts. Defaults to `body`. */
  variant?: TypographyVariant;
  /** Colour token from tokens.ts. Defaults to `text`. */
  color?: ColorToken;
  align?: 'auto' | 'left' | 'right' | 'center' | 'justify';
};

/**
 * The only text primitive for app UI: always a token font, size, line height and colour.
 * `style` is for layout (margins, flex). Don't use it to override type or colour.
 */
export function Text({ variant = 'body', color = 'text', align, style, ...rest }: TextProps) {
  return (
    <RNText
      {...rest}
      style={[typography[variant], { color: colors[color] }, align && { textAlign: align }, style]}
    />
  );
}
