import type { FirebaseOptions } from 'firebase/app';

const read = (value: string | undefined) => value?.trim() || undefined;

/**
 * Firebase web app config from `app/.env.local`. Null until at least the API key and project ID are set,
 * and then sign-in is unavailable (development builds offer "Browse with mock data" instead).
 * These values are public by design: Firebase security rules and the API protect the data.
 */
export const firebaseOptions: FirebaseOptions | null = (() => {
  const apiKey = read(process.env.EXPO_PUBLIC_FIREBASE_API_KEY);
  const projectId = read(process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID);
  if (!apiKey || !projectId) return null;
  return {
    apiKey,
    projectId,
    authDomain:
      read(process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN) ?? `${projectId}.firebaseapp.com`,
    appId: read(process.env.EXPO_PUBLIC_FIREBASE_APP_ID),
  };
})();

export const isAuthConfigured = firebaseOptions !== null;

/** host:port of the Firebase Auth emulator. Ignored outside development. */
export const authEmulatorHost = __DEV__
  ? read(process.env.EXPO_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST)
  : undefined;

/** host:port of the Firestore emulator. Ignored outside development. */
export const firestoreEmulatorHost = __DEV__
  ? read(process.env.EXPO_PUBLIC_FIRESTORE_EMULATOR_HOST)
  : undefined;

/** GitHub OAuth app client ID. Without it the GitHub button explains what's missing. */
export const githubClientId = read(process.env.EXPO_PUBLIC_GITHUB_CLIENT_ID);
