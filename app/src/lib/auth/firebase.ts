import { getApps, initializeApp } from 'firebase/app';
import { connectAuthEmulator, type Auth } from 'firebase/auth';

import { authEmulatorHost, firebaseOptions } from './config';
import { createAuth } from './create-auth';

let instance: Auth | null | undefined;

/** The Firebase Auth instance, created on first use. Null when Firebase isn't configured. */
export function getFirebaseAuth(): Auth | null {
  if (instance !== undefined) return instance;
  if (!firebaseOptions) return (instance = null);

  const app = getApps()[0] ?? initializeApp(firebaseOptions);
  const auth = createAuth(app);
  if (authEmulatorHost) {
    try {
      connectAuthEmulator(auth, `http://${authEmulatorHost}`, { disableWarnings: true });
    } catch {
      // Already connected (Fast Refresh): the existing connection stays.
    }
  }
  return (instance = auth);
}

/** Thrown by sign-in actions when there's no Firebase config. */
export class AuthNotConfiguredError extends Error {
  readonly code = 'devconnect/auth-not-configured';
  constructor() {
    super('Sign-in is not configured');
    this.name = 'AuthNotConfiguredError';
  }
}

export function requireFirebaseAuth(): Auth {
  const auth = getFirebaseAuth();
  if (!auth) throw new AuthNotConfiguredError();
  return auth;
}
