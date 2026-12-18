import type { DiscoveryDocument } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';

import { api } from '@/lib/api';

// Web: closes the OAuth popup once GitHub redirects back to the app (src/app/oauth/github.tsx).
WebBrowser.maybeCompleteAuthSession();

/** GitHub has no OIDC discovery document, so its endpoints are listed by hand. */
export const githubDiscovery: DiscoveryDocument = {
  authorizationEndpoint: 'https://github.com/login/oauth/authorize',
  tokenEndpoint: 'https://github.com/login/oauth/access_token',
};

/** Enough to read the profile and a verified email for the Firebase account. */
export const GITHUB_SCOPES = ['read:user', 'user:email'];

export type GitHubCodeExchange = { code: string; codeVerifier: string; redirectUri: string };

/**
 * POST /auth/github/token → { accessToken }. GitHub needs the OAuth app's client secret to turn the
 * code into a token, so the API does the exchange; the secret never ships in the app.
 */
export function exchangeGitHubCode(body: GitHubCodeExchange) {
  return api.post<{ accessToken: string }>('/auth/github/token', body, { auth: false });
}
