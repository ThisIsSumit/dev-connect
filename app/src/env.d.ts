// EXPO_PUBLIC_* variables the app reads. Expo inlines them at build time, but only when written
// as `process.env.EXPO_PUBLIC_NAME` (dot access), so they're declared here rather than indexed.
declare namespace __MetroModuleApi {
  interface ProcessEnv {
    /** API origin, e.g. https://api.devconnect.dev. Dev default: port 3000 on the Metro host. */
    EXPO_PUBLIC_API_URL?: string;
    /** Comma-separated features to load from the API instead of mocks, or "all". */
    EXPO_PUBLIC_LIVE_FEATURES?: string;
    /** Firebase web app config (Project settings > Your apps). Sign-in is off until key + project are set. */
    EXPO_PUBLIC_FIREBASE_API_KEY?: string;
    EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN?: string;
    EXPO_PUBLIC_FIREBASE_PROJECT_ID?: string;
    EXPO_PUBLIC_FIREBASE_APP_ID?: string;
    /** host:port of the Firebase Auth emulator, e.g. 127.0.0.1:9099. Development only. */
    EXPO_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST?: string;
    /** Development only: host:port of a local Firestore emulator. */
    EXPO_PUBLIC_FIRESTORE_EMULATOR_HOST?: string;
    /** Client ID of the GitHub OAuth app. The secret stays on the API (POST /auth/github/token). */
    EXPO_PUBLIC_GITHUB_CLIENT_ID?: string;
  }
}
