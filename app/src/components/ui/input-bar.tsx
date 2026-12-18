import { Send } from 'lucide-react-native';
import type { ComponentRef, Ref } from 'react';
import { StyleSheet, type TextInput } from 'react-native';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { borderWidth, colors, spacing } from '@/theme';

import { IconButton } from './icon-button';
import { TextField } from './text-field';

export type InputBarProps = {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  canSend: boolean;
  placeholder: string;
  /** Names the text field for screen readers, e.g. "Message". */
  accessibilityLabel: string;
  sendLabel?: string;
  maxLength?: number;
  autoFocus?: boolean;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
};

/**
 * A growing text field and a Send button, pinned to the bottom of the screen. Put it last inside a
 * keyboard-controller KeyboardAvoidingView: it drops the safe-area padding while the keyboard is up.
 */
export function InputBar({
  value,
  onChangeText,
  onSend,
  canSend,
  placeholder,
  accessibilityLabel,
  sendLabel = 'Send',
  maxLength,
  autoFocus,
  inputRef,
}: InputBarProps) {
  const insets = useSafeAreaInsets();
  const { progress } = useReanimatedKeyboardAnimation();
  const closedPadding = Math.max(insets.bottom, spacing[2]);
  // With the keyboard up, the safe-area inset is under the keyboard; drop it so there's no gap.
  const animated = useAnimatedStyle(() => ({
    paddingBottom: interpolate(progress.get(), [0, 1], [closedPadding, spacing[2]]),
  }));

  return (
    <Animated.View style={[styles.root, animated]}>
      <TextField
        ref={inputRef}
        multiline
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        accessibilityLabel={accessibilityLabel}
        maxLength={maxLength}
        autoFocus={autoFocus}
        containerStyle={styles.input}
      />
      <IconButton
        icon={Send}
        iconSize="md"
        accessibilityLabel={sendLabel}
        active={canSend}
        disabled={!canSend}
        onPress={onSend}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing[1],
    paddingLeft: spacing[4],
    paddingRight: spacing[1],
    paddingTop: spacing[2],
    borderTopWidth: borderWidth,
    borderTopColor: colors.divider,
    backgroundColor: colors.bg,
  },
  input: { flex: 1 },
});
