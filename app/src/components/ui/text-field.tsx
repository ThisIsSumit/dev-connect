import type { LucideIcon } from 'lucide-react-native';
import { X } from 'lucide-react-native';
import type { ComponentRef, ReactNode, Ref } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import {
  borderWidth,
  colors,
  icon as iconTokens,
  radii,
  spacing,
  textField,
  touchTarget,
  typography,
} from '@/theme';

export type TextFieldProps = Omit<TextInputProps, 'style'> & {
  /** Leading lucide icon, e.g. Search. */
  icon?: LucideIcon;
  /** Shows a clear button while there's text. */
  onClear?: () => void;
  /** `pill` (default) or `search`: the taller, rounded-rectangle Discover search box. */
  variant?: 'pill' | 'search';
  /** A button at the end of the field. It brings its own padding. */
  right?: ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

const clearSlop = (touchTarget - iconTokens.size.sm) / 2;

/** Input on surface with a 1px border. Multiline inputs grow up to `textField.maxHeight`. */
export function TextField({
  icon: Icon,
  onClear,
  variant = 'pill',
  right,
  containerStyle,
  multiline,
  value,
  ref,
  ...rest
}: TextFieldProps) {
  return (
    <View style={[styles.root, variant === 'search' && styles.search, containerStyle]}>
      {Icon ? (
        <Icon
          size={variant === 'search' ? iconTokens.size.xsm : iconTokens.size.sm}
          strokeWidth={iconTokens.strokeWidth}
          color={iconTokens.color}
        />
      ) : null}
      <TextInput
        ref={ref}
        value={value}
        multiline={multiline}
        // A browser's text area is two lines tall otherwise. Phones grow it by themselves.
        rows={Platform.OS === 'web' && multiline ? (value ?? '').split('\n').length : undefined}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        cursorColor={colors.accent}
        keyboardAppearance="dark"
        {...rest}
        style={[
          styles.input,
          variant === 'search' && styles.searchInput,
          multiline && styles.multiline,
        ]}
      />
      {onClear && value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear"
          hitSlop={clearSlop}
          onPress={onClear}
        >
          <X
            size={iconTokens.size.sm}
            strokeWidth={iconTokens.strokeWidth}
            color={iconTokens.color}
          />
        </Pressable>
      ) : null}
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    minHeight: textField.height,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    paddingHorizontal: spacing[3],
    borderRadius: radii.full,
    borderWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  search: {
    minHeight: textField.searchHeight,
    gap: spacing[3.5],
    paddingHorizontal: spacing[3.5],
    borderRadius: radii.card,
  },
  searchInput: { minHeight: textField.searchHeight - borderWidth * 2 },
  input: {
    flex: 1,
    // On web an input won't go below its default width otherwise, and squeezes the icons.
    minWidth: 0,
    minHeight: textField.height - borderWidth * 2,
    fontFamily: typography.body.fontFamily,
    fontSize: typography.body.fontSize,
    color: colors.text,
    paddingVertical: 0,
  },
  multiline: {
    maxHeight: textField.maxHeight,
    lineHeight: typography.body.lineHeight,
    paddingTop: spacing[2],
    paddingBottom: spacing[2],
  },
});
