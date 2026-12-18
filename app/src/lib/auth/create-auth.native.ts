import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FirebaseApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import type { Auth, Persistence, ReactNativeAsyncStorage } from 'firebase/auth';

/*
 * Metro resolves `firebase/auth` to Firebase's React Native build, which exports
 * getReactNativePersistence. TypeScript sees the web typings instead (the package lists its `types`
 * condition before `react-native`), so the function is typed here.
 */
const { getAuth, initializeAuth } = FirebaseAuth;
const { getReactNativePersistence } = FirebaseAuth as typeof FirebaseAuth & {
  getReactNativePersistence: (storage: ReactNativeAsyncStorage) => Persistence;
};

/**
 * iOS and Android: keep the session in AsyncStorage, so the user stays signed in across launches.
 * (`getAuth` alone would fall back to memory and sign out on every restart.)
 */
export function createAuth(app: FirebaseApp): Auth {
  try {
    return initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
  } catch {
    // Fast Refresh re-ran this module after Auth was already initialised for the app.
    return getAuth(app);
  }
}
