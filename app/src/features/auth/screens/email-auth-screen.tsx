import { router } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button, FormField, Text } from '@/components/ui';
import { createAccount, describeAuthError, signInWithEmail, type AuthField } from '@/lib/auth';
import { spacing } from '@/theme';

import { AuthFormLayout } from '../components/auth-form-layout';
import { FormError } from '../components/form-error';
import { PasswordField } from '../components/password-field';
import { TextLink } from '../components/text-link';
import {
  MIN_PASSWORD_LENGTH,
  validateAuthForm,
  type AuthErrors,
  type AuthMode,
  type AuthValues,
} from '../validation';

const COPY: Record<AuthMode, { title: string; subtitle: string; submit: string }> = {
  'sign-in': {
    title: 'Sign in',
    subtitle: 'Welcome back. Use the email you signed up with.',
    submit: 'Sign in',
  },
  'sign-up': {
    title: 'Create account',
    subtitle: 'Join with your email. You can link GitHub later.',
    submit: 'Create account',
  },
};

const FIELD_ORDER: readonly AuthField[] = ['name', 'email', 'password'];
type InputRef = ComponentRef<typeof TextInput>;

/**
 * Email sign-in and sign-up. A field's error shows once the user has left it (or pressed submit),
 * then updates as they type. Errors from Firebase land on the field they're about, or above the
 * button. On success the route guards take over and leave the (auth) screens.
 */
export function EmailAuthScreen({ mode }: { mode: AuthMode }) {
  const copy = COPY[mode];
  const signUp = mode === 'sign-up';

  const [values, setValues] = useState<AuthValues>({ name: '', email: '', password: '' });
  const [touched, setTouched] = useState<Partial<Record<AuthField, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<AuthErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const nameRef = useRef<InputRef>(null);
  const emailRef = useRef<InputRef>(null);
  const passwordRef = useRef<InputRef>(null);
  // Only called from event handlers, never during render.
  const focus = (field: AuthField) =>
    ({ name: nameRef, email: emailRef, password: passwordRef })[field].current?.focus();

  const clientErrors = validateAuthForm(values, mode);
  const errorFor = (field: AuthField) =>
    (touched[field] || submitted ? clientErrors[field] : undefined) ?? serverErrors[field];

  const change = (field: AuthField) => (text: string) => {
    setValues((v) => ({ ...v, [field]: text }));
    setServerErrors((e) => ({ ...e, [field]: undefined }));
    setFormError(null);
  };
  const blur = (field: AuthField) => () => setTouched((t) => ({ ...t, [field]: true }));

  const submit = async () => {
    if (pending) return;
    setSubmitted(true);
    const firstInvalid = FIELD_ORDER.find((f) => clientErrors[f]);
    if (firstInvalid) {
      focus(firstInvalid);
      return;
    }
    setPending(true);
    setFormError(null);
    try {
      if (signUp) await createAccount(values.name, values.email, values.password);
      else await signInWithEmail(values.email, values.password);
    } catch (error) {
      const failure = describeAuthError(error);
      if (failure.field) {
        setServerErrors({ [failure.field]: failure.message });
        focus(failure.field);
      } else {
        setFormError(failure.message);
      }
      setPending(false);
    }
  };

  return (
    <AuthFormLayout
      title={copy.title}
      subtitle={copy.subtitle}
      footer={
        <SwitchMode
          prompt={signUp ? 'Already have an account?' : 'New to DevConnect?'}
          action={signUp ? 'Sign in' : 'Create an account'}
          onPress={() => router.replace(signUp ? '/sign-in' : '/sign-up')}
        />
      }
    >
      {signUp ? (
        <FormField
          ref={nameRef}
          label="Name"
          value={values.name}
          onChangeText={change('name')}
          onBlur={blur('name')}
          error={errorFor('name')}
          placeholder="Ada Lovelace"
          autoComplete="name"
          textContentType="name"
          autoCapitalize="words"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => focus('email')}
        />
      ) : null}

      <FormField
        ref={emailRef}
        label="Email"
        value={values.email}
        onChangeText={change('email')}
        onBlur={blur('email')}
        error={errorFor('email')}
        placeholder="you@example.com"
        autoComplete="email"
        textContentType="emailAddress"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => focus('password')}
      />

      <View style={styles.passwordGroup}>
        <PasswordField
          ref={passwordRef}
          label="Password"
          value={values.password}
          onChangeText={change('password')}
          onBlur={blur('password')}
          error={errorFor('password')}
          hint={signUp ? `At least ${MIN_PASSWORD_LENGTH} characters.` : undefined}
          autoComplete={signUp ? 'new-password' : 'current-password'}
          textContentType={signUp ? 'newPassword' : 'password'}
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
        />
        {signUp ? null : (
          <TextLink
            label="Forgot password?"
            style={styles.forgot}
            onPress={() =>
              router.push({ pathname: '/forgot-password', params: { email: values.email.trim() } })
            }
          />
        )}
      </View>

      <View style={styles.submit}>
        <FormError message={formError} />
        <Button
          label={copy.submit}
          size="lg"
          fullWidth
          loading={pending}
          onPress={() => void submit()}
        />
      </View>
    </AuthFormLayout>
  );
}

function SwitchMode({
  prompt,
  action,
  onPress,
}: {
  prompt: string;
  action: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.switchRow}>
      <Text variant="caption" color="muted">
        {prompt}
      </Text>
      <TextLink label={action} onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  passwordGroup: { gap: spacing[3] },
  forgot: { alignSelf: 'flex-end' },
  submit: { gap: spacing[3], marginTop: spacing[2] },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[1.5] },
});
