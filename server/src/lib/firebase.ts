import { getApps, initializeApp } from 'firebase-admin/app';
import { type Auth, type DecodedIdToken, getAuth } from 'firebase-admin/auth';

import { env } from './env.js';
import { AppError } from './errors.js';

let auth: Auth | undefined;

/**
 * Checks a Firebase ID token's signature, expiry, audience and issuer. Only the project id is
 * needed: firebase-admin fetches Google's public signing keys and caches them. No service account.
 */
export async function verifyIdToken(idToken: string): Promise<DecodedIdToken> {
  if (!env.FIREBASE_PROJECT_ID) {
    throw new AppError(503, 'AUTH_NOT_CONFIGURED', 'Sign-in is not configured on this server');
  }
  auth ??= getAuth(getApps()[0] ?? initializeApp({ projectId: env.FIREBASE_PROJECT_ID }));
  return auth.verifyIdToken(idToken);
}
