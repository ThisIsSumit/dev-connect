import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { Button, Card, FormField, HeaderBar, Screen, Text } from '@/components/ui';
import { describeAuthError, hasRecentSignIn, signInMethod, signOut } from '@/lib/auth';
import { confirmAction } from '@/lib/confirm';
import { spacing } from '@/theme';

import { useCurrentUser } from '../../profile/api/profile';
import { RecentSignInRequiredError, useDeleteAccount } from '../api/account';

const WRONG_PASSWORD = new Set([
  'auth/invalid-credential',
  'auth/invalid-login-credentials',
  'auth/wrong-password',
  'auth/missing-password',
]);

const codeOf = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : undefined;

/**
 * Delete account: proves it's you (password again, or a fresh GitHub sign-in), asks for the
 * handle as a last check, then deletes the profile and the sign-in account.
 */
export function DeleteAccountScreen() {
  const handle = useCurrentUser().data?.handle ?? '';
  const method = signInMethod();
  const deletion = useDeleteAccount();
  const [password, setPassword] = useState('');
  const [typedHandle, setTypedHandle] = useState('');
  const [passwordError, setPasswordError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  // Checked once: GitHub accounts can't re-enter a password, so they need a fresh sign-in.
  const [needsSignIn] = useState(() => method === 'github' && !hasRecentSignIn());

  const confirmed =
    handle !== '' &&
    typedHandle.trim().replace(/^@/, '').toLowerCase() === handle.toLowerCase() &&
    (method !== 'password' || password.length > 0);

  const submit = () => {
    if (!confirmed || deletion.isPending) return;
    setPasswordError(undefined);
    setFormError(undefined);
    confirmAction(
      {
        title: 'Delete your account?',
        message: `@${handle} and everything in it will be gone for good.`,
        confirmLabel: 'Delete',
        destructive: true,
      },
      () =>
        deletion.mutate(
          { password: method === 'password' ? password : undefined },
          {
            // Success signs out: the route guards take over from here.
            onError: (error) => {
              if (WRONG_PASSWORD.has(codeOf(error) ?? '')) {
                setPasswordError("That password isn't right.");
              } else if (error instanceof RecentSignInRequiredError) {
                setFormError('Sign in with GitHub again, then delete within a few minutes.');
              } else {
                setFormError(describeAuthError(error).message);
              }
            },
          },
        ),
    );
  };

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <HeaderBar title="Delete account" divider />
      <KeyboardAwareScrollView
        bottomOffset={spacing[6]}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <Card>
          <Text variant="rowTitle">This can&apos;t be undone</Text>
          <Text variant="bodySm" color="textSoft">
            Deleting your account removes your profile, posts, comments, likes, follows, projects
            and settings. Jobs you shared stay up without your name.
          </Text>
        </Card>

        {needsSignIn ? (
          <View style={styles.form}>
            <Text variant="bodySm" color="textSoft">
              For your security, sign in with GitHub again, then come back here within a few
              minutes.
            </Text>
            <Button
              label="Sign out to sign in again"
              variant="secondary"
              size="lg"
              fullWidth
              onPress={() => void signOut()}
            />
          </View>
        ) : (
          <View style={styles.form}>
            {method === 'password' ? (
              <FormField
                label="Password"
                value={password}
                onChangeText={(v) => {
                  setPassword(v);
                  setPasswordError(undefined);
                }}
                error={passwordError}
                secureTextEntry
                autoComplete="current-password"
                textContentType="password"
                autoCapitalize="none"
                autoCorrect={false}
              />
            ) : null}
            <FormField
              label={`Type ${handle ? `@${handle}` : 'your handle'} to confirm`}
              value={typedHandle}
              onChangeText={setTypedHandle}
              mono
              prefix={
                <Text variant="handleInput" color="muted" importantForAccessibility="no">
                  @
                </Text>
              }
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              returnKeyType="done"
              onSubmitEditing={submit}
            />
            {formError ? (
              <Text variant="small" color="danger" role="alert">
                {formError}
              </Text>
            ) : null}
            <Button
              label="Delete account"
              variant="outline"
              size="lg"
              fullWidth
              disabled={!confirmed}
              loading={deletion.isPending}
              onPress={submit}
            />
          </View>
        )}
      </KeyboardAwareScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing[6], paddingHorizontal: spacing[4], paddingTop: spacing[4] },
  form: { gap: spacing[4] },
});
