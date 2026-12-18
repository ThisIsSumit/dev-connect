import { errorMessage, isApiError } from '@/lib/api';

/** Which form field an error belongs to; none means it's shown above the submit button. */
export type AuthField = 'name' | 'email' | 'password';
export type AuthFailure = { field?: AuthField; message: string };

const MESSAGES: Readonly<Record<string, AuthFailure>> = {
  'devconnect/auth-not-configured': {
    message: "Sign-in isn't set up yet. Add the EXPO_PUBLIC_FIREBASE_* keys to app/.env.local.",
  },
  'auth/invalid-email': { field: 'email', message: 'Enter a valid email address.' },
  'auth/missing-email': { field: 'email', message: 'Enter your email.' },
  'auth/missing-password': { field: 'password', message: 'Enter your password.' },
  // With email enumeration protection on (the default), Firebase answers both of these the same way.
  'auth/invalid-credential': { message: 'Email or password is incorrect.' },
  'auth/invalid-login-credentials': { message: 'Email or password is incorrect.' },
  'auth/wrong-password': { message: 'Email or password is incorrect.' },
  'auth/user-not-found': { message: 'Email or password is incorrect.' },
  'auth/email-already-in-use': {
    field: 'email',
    message: 'An account already uses this email. Sign in instead.',
  },
  'auth/weak-password': { field: 'password', message: 'Use at least 8 characters.' },
  'auth/password-does-not-meet-requirements': {
    field: 'password',
    message: "That password doesn't meet the project's password policy.",
  },
  'auth/user-disabled': { message: 'This account has been disabled.' },
  'auth/too-many-requests': { message: 'Too many attempts. Wait a minute, then try again.' },
  'auth/network-request-failed': { message: "Can't reach the server. Check your connection." },
  'auth/operation-not-allowed': {
    message: "This sign-in method isn't enabled for the Firebase project.",
  },
  'auth/account-exists-with-different-credential': {
    message: 'An account with this email already exists. Continue with email instead.',
  },
  'auth/requires-recent-login': {
    message: 'Sign in again, then try within a few minutes.',
  },
  'auth/invalid-api-key': { message: 'The Firebase API key in app/.env.local is not valid.' },
};

function codeOf(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined;
  return typeof error.code === 'string' ? error.code : undefined;
}

/** A short, user-facing message for a Firebase Auth or API error, and the field it belongs to. */
export function describeAuthError(error: unknown): AuthFailure {
  if (isApiError(error)) return { message: errorMessage(error) };
  const code = codeOf(error);
  const known = code ? MESSAGES[code] : undefined;
  if (known) return known;
  if (__DEV__) console.warn('Unhandled auth error', code, error);
  return { message: 'Something went wrong. Try again.' };
}
