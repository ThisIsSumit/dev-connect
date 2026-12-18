import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { borderWidth, colors, radii, spacing, textField, typography } from '@/theme';

import { Text } from './text';

export type FormFieldProps = Omit<TextInputProps, 'style'> & {
  label: string;
  /** Shown under the input in `danger`, and announced to screen readers. Hides `hint`. */
  error?: string | null;
  /** Help text under the input, e.g. "At least 8 characters". */
  hint?: string;
  /** `success` for good news, e.g. "@ada is available". Muted by default. */
  hintColor?: 'muted' | 'success';
  /** Leading content inside the box, before the input, e.g. a mono "@". */
  prefix?: ReactNode;
  /** Type in JetBrains Mono (handles). */
  mono?: boolean;
  /** Trailing control inside the box, e.g. a show/hide password button. */
  accessory?: ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

/**
 * Labelled single-line input: the Discover search box (46pt, card radius, surface) with a label
 * above and an error or hint below. The border turns accent while focused and danger on error.
 */
export function FormField({
  label,
  error,
  hint,
  hintColor = 'muted',
  prefix,
  mono = false,
  accessory,
  containerStyle,
  onFocus,
  onBlur,
  ref,
  ...rest
}: FormFieldProps) {
  const [focused, setFocused] = useState(false);
  const message = error ?? hint;

  return (
    <View style={[styles.root, containerStyle]}>
      <Text variant="labelSm" color="textSoft">
        {label}
      </Text>
      <View style={[styles.box, focused && styles.focused, error ? styles.invalid : null]}>
        {prefix}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          aria-invalid={Boolean(error)}
          placeholderTextColor={colors.muted}
          selectionColor={colors.accent}
          cursorColor={colors.accent}
          keyboardAppearance="dark"
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
          style={[styles.input, mono && styles.mono, rest.multiline && styles.multiline]}
        />
        {accessory}
      </View>
      {message ? (
        <Text
          variant="small"
          color={error ? 'danger' : hintColor}
          accessibilityLiveRegion={error ? 'polite' : 'none'}
          role={error ? 'alert' : undefined}
        >
          {message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing[1.5] },
  box: {
    minHeight: textField.fieldHeight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing[3.5],
    borderRadius: radii.card,
    borderWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  focused: { borderColor: colors.accent },
  invalid: { borderColor: colors.danger },
  input: {
    flex: 1,
    alignSelf: 'stretch',
    minHeight: textField.fieldHeight - borderWidth * 2,
    paddingRight: spacing[3.5],
    paddingVertical: 0,
    fontFamily: typography.body.fontFamily,
    fontSize: typography.body.fontSize,
    color: colors.text,
    // Web: the box's border already shows focus; drop the browser's own focus ring. Chrome draws
    // `outline-style: auto` at any width, so the style has to change too.
    outlineWidth: 0,
    outlineStyle: 'solid',
  },
  multiline: {
    minHeight: textField.multilineMinHeight,
    maxHeight: textField.maxHeight,
    paddingVertical: spacing[3],
    lineHeight: typography.body.lineHeight,
    textAlignVertical: 'top',
  },
  mono: {
    fontFamily: typography.handleInput.fontFamily,
    fontSize: typography.handleInput.fontSize,
  },
});
