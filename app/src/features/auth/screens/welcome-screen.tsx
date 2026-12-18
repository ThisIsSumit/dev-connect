import { router } from 'expo-router';
import { Mail } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, CodeBlock, DottedBackground, Text } from '@/components/ui';
import { isAuthConfigured } from '@/lib/auth';
import { useAuthStore } from '@/lib/stores/auth';
import { opacity, spacing, touchTarget, typography } from '@/theme';

import { FormError } from '../components/form-error';
import { GitHubMark } from '../components/github-mark';
import { useGitHubSignIn } from '../hooks/use-github-sign-in';

const HELLO = `const me = await devconnect.join({
  stack: ['react-native', 'rust'],
  shipping: true,
});`;

/** Development without Firebase config: skip sign-in and browse the mock data. */
const SHOW_GUEST = __DEV__ && !isAuthConfigured;

/**
 * First screen for signed-out users: the profile cover's dot grid with a code card, the wordmark,
 * a one-line pitch, and the two ways in.
 */
export function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const github = useGitHubSignIn();
  const enterGuest = useAuthStore((s) => s.enterGuest);

  return (
    <View style={styles.root}>
      <View style={[styles.hero, { paddingTop: insets.top }]}>
        <DottedBackground offsetY={insets.top} style={StyleSheet.absoluteFill} />
        <CodeBlock code={HELLO} language="typescript" filename="hello.ts" copyable={false} />
      </View>

      <View style={[styles.panel, { paddingBottom: Math.max(insets.bottom, spacing[4]) }]}>
        <View style={styles.intro}>
          <Text variant="screenTitle" accessibilityRole="header" accessibilityLabel="DevConnect">
            dev
            <Text variant="screenTitle" color="accent">
              connect
            </Text>
          </Text>
          <Text variant="body" color="textSoft">
            Where developers share what they ship.
          </Text>
        </View>

        <View style={styles.actions}>
          <FormError message={github.error} />
          <Button
            label="Continue with GitHub"
            icon={GitHubMark}
            size="lg"
            fullWidth
            loading={github.pending}
            disabled={!github.ready}
            onPress={() => void github.start()}
          />
          <Button
            label="Continue with email"
            icon={Mail}
            variant="secondary"
            size="lg"
            fullWidth
            disabled={github.pending}
            onPress={() => router.push('/sign-in')}
          />
          {SHOW_GUEST ? (
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Development only: Firebase isn't configured in app/.env.local"
              onPress={enterGuest}
              style={({ pressed }) => [styles.guest, pressed && { opacity: opacity.pressed }]}
            >
              <Text variant="caption" color="muted" align="center">
                {"Firebase isn't configured. "}
                <Text variant="caption" color="accent">
                  Browse with mock data
                </Text>
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hero: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing[4],
  },
  panel: {
    gap: spacing[7],
    paddingHorizontal: spacing[4],
    paddingTop: spacing[7],
  },
  intro: { gap: spacing[1.5] },
  actions: { gap: spacing[3] },
  guest: {
    minHeight: touchTarget,
    justifyContent: 'center',
    // Keeps the 44pt target without pushing the buttons up more than one line of text.
    marginBottom: -(touchTarget - typography.caption.lineHeight) / 2,
  },
});
