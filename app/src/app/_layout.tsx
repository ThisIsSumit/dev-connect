import { useFonts } from 'expo-font';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { ToastHost } from '@/components/ui';
import { ChatSession } from '@/features/messages/components/chat-session';
import { PushSession } from '@/features/notifications/components/push-session';
import { ProfileCheckError } from '@/features/onboarding/components/profile-check-error';
import { useProfileStatus } from '@/features/onboarding/hooks/use-profile-status';
import { ApiProvider } from '@/lib/api';
import { useAuthSession } from '@/lib/auth';
import { useAuthStatus } from '@/lib/stores/auth';
import { colors, fontAssets } from '@/theme';

// Deep links straight into a stack screen (e.g. /chat/c_mara) still get the tabs underneath,
// so Back has somewhere to go.
export const unstable_settings = {
  anchor: '(tabs)',
};

// Keep the native splash screen visible until fonts are loaded, the saved session is restored and
// we know whether the account has a profile.
void SplashScreen.preventAutoHideAsync();

const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.accent,
    background: colors.bg,
    card: colors.bg,
    text: colors.text,
    border: colors.border,
    notification: colors.like,
  },
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const ready = fontsLoaded || fontError !== null;

  useEffect(() => {
    if (fontError) {
      console.warn('Failed to load fonts', fontError);
    }
  }, [fontError]);

  if (!ready) {
    return null;
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      <ApiProvider>
        {/* The app is edge-to-edge (SDK 58), and screens inset themselves with safe-area-context.
            Without these flags KeyboardProvider also pads the root for the system bars when it
            can't detect edge-to-edge (Expo Go), doubling the top and bottom insets. */}
        <KeyboardProvider statusBarTranslucent navigationBarTranslucent preserveEdgeToEdge>
          <ThemeProvider value={navigationTheme}>
            <StatusBar style="light" />
            <RootNavigator />
            <ToastHost />
          </ThemeProvider>
        </KeyboardProvider>
      </ApiProvider>
    </GestureHandlerRootView>
  );
}

/**
 * Route guards. Signed out: only the (auth) screens. Signed in without a profile: only onboarding.
 * Signed in with one: the app. When either state flips, the router leaves the screens that just
 * became unavailable (finishing onboarding lands on the Feed, the anchor).
 */
function RootNavigator() {
  useAuthSession();
  const status = useAuthStatus();
  const profile = useProfileStatus();
  const signedIn = status === 'signedIn';
  const loading = status === 'loading' || (signedIn && profile.status === 'loading');

  useEffect(() => {
    if (!loading) SplashScreen.hide();
  }, [loading]);

  if (loading) {
    return null;
  }
  if (signedIn && profile.status === 'error') {
    return <ProfileCheckError error={profile.error} onRetry={profile.retry} />;
  }
  const ready = signedIn && profile.status === 'ready';
  const onboarding = signedIn && profile.status === 'missing';
  // Where a screen that just became unavailable goes. Without it the router falls back to the
  // anchor, which may itself be blocked (e.g. the Feed during onboarding).
  // The `{ name }` form replaces the blocked screen in the same render; a string is a link.
  const home = { name: ready ? '(tabs)' : onboarding ? 'onboarding' : '(auth)' };

  return (
    <>
      {ready ? <ChatSession /> : null}
      {ready ? <PushSession /> : null}
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Protected guard={ready} redirectTo={home}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="chat/[id]" />
          <Stack.Screen name="user/[handle]" />
          <Stack.Screen name="user/[handle]/followers" />
          <Stack.Screen name="user/[handle]/following" />
          <Stack.Screen name="post/new" options={{ presentation: 'fullScreenModal' }} />
          <Stack.Screen name="post/[id]" />
          <Stack.Screen name="tag/[tag]" />
          <Stack.Screen name="bookmarks" />
          <Stack.Screen name="edit-profile" />
          <Stack.Screen name="settings/index" />
          <Stack.Screen name="settings/delete-account" />
        </Stack.Protected>
        <Stack.Protected guard={onboarding} redirectTo={home}>
          <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn} redirectTo={home}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        {/* GitHub's OAuth redirect; it only steps back to where the user was. */}
        <Stack.Screen name="oauth/github" options={{ animation: 'none' }} />
        {/* Dev-only component catalogue; unreachable in release builds. */}
        <Stack.Protected guard={__DEV__}>
          <Stack.Screen name="storybook" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
});
