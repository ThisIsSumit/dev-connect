import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, FormField } from '@/components/ui';
import { describeAuthError, sendPasswordReset } from '@/lib/auth';
import { spacing } from '@/theme';

import { AuthFormLayout } from '../components/auth-form-layout';
import { FormError } from '../components/form-error';
import { TextLink } from '../components/text-link';
import { validateEmail } from '../validation';

/**
 * Asks for an email and sends Firebase's reset link. The confirmation reads the same whether or not
 * an account exists, so the screen can't be used to find out who has signed up.
 */
export function ForgotPasswordScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [touched, setTouched] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const clientError = touched || submitted ? validateEmail(email) : undefined;

  const submit = async () => {
    if (pending) return;
    setSubmitted(true);
    if (validateEmail(email)) return;
    setPending(true);
    setFormError(null);
    try {
      await sendPasswordReset(email);
      setSentTo(email.trim());
    } catch (error) {
      const failure = describeAuthError(error);
      if (failure.field === 'email') setFieldError(failure.message);
      else setFormError(failure.message);
    } finally {
      setPending(false);
    }
  };

  if (sentTo) {
    return (
      <AuthFormLayout
        title="Check your inbox"
        subtitle={`If an account exists for ${sentTo}, we've sent it a link to choose a new password. It can take a minute to arrive.`}
      >
        <View style={styles.sentActions}>
          <Button label="Back to sign in" size="lg" fullWidth onPress={() => router.back()} />
          <TextLink
            label="Use a different email"
            style={styles.center}
            onPress={() => {
              setSentTo(null);
              setSubmitted(false);
              setTouched(false);
            }}
          />
        </View>
      </AuthFormLayout>
    );
  }

  return (
    <AuthFormLayout
      title="Reset password"
      subtitle="Enter your account's email and we'll send you a link to choose a new password."
    >
      <FormField
        label="Email"
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          setFieldError(null);
          setFormError(null);
        }}
        onBlur={() => setTouched(true)}
        error={clientError ?? fieldError}
        placeholder="you@example.com"
        autoComplete="email"
        textContentType="emailAddress"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus={!params.email}
        returnKeyType="send"
        onSubmitEditing={() => void submit()}
      />
      <View style={styles.submit}>
        <FormError message={formError} />
        <Button
          label="Send reset link"
          size="lg"
          fullWidth
          loading={pending}
          onPress={() => void submit()}
        />
      </View>
    </AuthFormLayout>
  );
}

const styles = StyleSheet.create({
  submit: { gap: spacing[3], marginTop: spacing[2] },
  sentActions: { gap: spacing[5] },
  center: { alignSelf: 'center' },
});
