import { makeRedirectUri, useAuthRequest } from 'expo-auth-session';
import { useState } from 'react';

import { describeAuthError, githubClientId, signInWithGitHubToken } from '@/lib/auth';

import { exchangeGitHubCode, githubDiscovery, GITHUB_SCOPES } from '../api/github';

/**
 * Where GitHub sends the user back. Native: devconnect://oauth/github (a development or release
 * build: Expo Go can't receive it). Web: <origin>/oauth/github. Register it as the OAuth app's
 * callback URL. The route file src/app/oauth/github.tsx catches the deep link.
 */
const redirectUri = makeRedirectUri({ scheme: 'devconnect', path: 'oauth/github' });

const NOT_CONFIGURED =
  "GitHub sign-in isn't set up yet. Add EXPO_PUBLIC_GITHUB_CLIENT_ID to app/.env.local.";

/**
 * "Continue with GitHub": the authorization-code flow with PKCE in the system browser, the code
 * exchanged for a token by the API, then a Firebase sign-in with that token.
 * Cancelling the browser is not an error.
 */
export function useGitHubSignIn() {
  const [request, , promptAsync] = useAuthRequest(
    { clientId: githubClientId ?? '', scopes: GITHUB_SCOPES, redirectUri, usePKCE: true },
    githubDiscovery,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    if (!githubClientId) {
      setError(NOT_CONFIGURED);
      return;
    }
    if (!request?.codeVerifier) return;
    setError(null);
    setPending(true);
    try {
      // Web: must be the first await after the tap, or the browser blocks the popup.
      const result = await promptAsync();
      if (result.type !== 'success') return;
      const code = result.params['code'];
      if (!code) throw new Error('GitHub returned no code');
      const { accessToken } = await exchangeGitHubCode({
        code,
        codeVerifier: request.codeVerifier,
        redirectUri,
      });
      await signInWithGitHubToken(accessToken);
    } catch (e) {
      setError(describeAuthError(e).message);
    } finally {
      setPending(false);
    }
  };

  return {
    start,
    pending,
    error,
    /** False until the request (PKCE challenge) is ready; the button waits for it. */
    ready: !githubClientId || request !== null,
  };
}
