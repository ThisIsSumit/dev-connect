import { Check } from 'lucide-react-native';
import type { ComponentRef, RefObject } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { FormField, Text } from '@/components/ui';
import { colors, icon, spacing } from '@/theme';

import type { AvailabilityState } from '../api/onboarding';
import { HANDLE_MAX_LENGTH, HANDLE_MIN_LENGTH } from '../handle';
import { StepHeading } from './onboarding-layout';

type InputRef = ComponentRef<typeof TextInput>;

export type ProfileStepProps = {
  handle: string;
  name: string;
  /** A rule the handle breaks, or the server's answer when it was taken at the last moment. */
  handleError?: string;
  nameError?: string;
  availability: AvailabilityState;
  handleRef: RefObject<InputRef | null>;
  nameRef: RefObject<InputRef | null>;
  onChangeHandle: (text: string) => void;
  onChangeName: (text: string) => void;
  onBlurHandle: () => void;
  onBlurName: () => void;
  onSubmit: () => void;
};

const HANDLE_HINT = `${HANDLE_MIN_LENGTH}-${HANDLE_MAX_LENGTH} lowercase letters, numbers, dots or underscores.`;

/** What the handle field says about availability, when no rule is broken. */
function availabilityMessage(state: AvailabilityState, handle: string) {
  switch (state) {
    case 'checking':
      return { hint: 'Checking availability…' };
    case 'available':
      return { hint: `@${handle} is available.`, success: true };
    case 'taken':
      return { error: `@${handle} is taken. Try another.` };
    case 'reserved':
      return { error: "That handle isn't available. Try another." };
    case 'unknown':
      return { hint: "Couldn't check availability. You can still continue." };
    case 'idle':
      return { hint: HANDLE_HINT };
  }
}

/** Step 1: a unique handle, checked as you type, and your name. */
export function ProfileStep({
  handle,
  name,
  handleError,
  nameError,
  availability,
  handleRef,
  nameRef,
  onChangeHandle,
  onChangeName,
  onBlurHandle,
  onBlurName,
  onSubmit,
}: ProfileStepProps) {
  const status = handleError ? { error: handleError } : availabilityMessage(availability, handle);

  return (
    <KeyboardAwareScrollView
      bottomOffset={spacing[6]}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
    >
      <StepHeading
        title="Pick your handle"
        subtitle="It's how people find and mention you. You can change it later."
      />
      <View style={styles.form}>
        <FormField
          ref={handleRef}
          label="Handle"
          value={handle}
          onChangeText={onChangeHandle}
          onBlur={onBlurHandle}
          error={status.error}
          hint={status.hint}
          hintColor={status.success ? 'success' : 'muted'}
          mono
          prefix={
            <Text variant="handleInput" color="muted" importantForAccessibility="no">
              @
            </Text>
          }
          accessory={<AvailabilityIcon state={handleError ? 'idle' : availability} />}
          placeholder="yourname"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username-new"
          textContentType="username"
          spellCheck={false}
          maxLength={HANDLE_MAX_LENGTH + 1}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => nameRef.current?.focus()}
        />
        <FormField
          ref={nameRef}
          label="Name"
          value={name}
          onChangeText={onChangeName}
          onBlur={onBlurName}
          error={nameError}
          placeholder="Ada Lovelace"
          autoComplete="name"
          textContentType="name"
          autoCapitalize="words"
          returnKeyType="next"
          onSubmitEditing={onSubmit}
        />
      </View>
    </KeyboardAwareScrollView>
  );
}

/** Spinner while checking, a check mark once it's free. The text under the field says the rest. */
function AvailabilityIcon({ state }: { state: AvailabilityState }) {
  if (state === 'checking') {
    return <ActivityIndicator size="small" color={colors.muted} style={styles.accessory} />;
  }
  if (state === 'available') {
    return (
      <View style={styles.accessory}>
        <Check size={icon.size.sm} strokeWidth={icon.strokeWidth} color={colors.success} />
      </View>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing[4],
    paddingTop: spacing[2],
    paddingBottom: spacing[6],
  },
  form: { gap: spacing[4], marginTop: spacing[6] },
  accessory: { marginRight: spacing[3.5] },
});
