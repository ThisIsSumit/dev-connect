import type { FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';

/**
 * Web: `getAuth` keeps the session in IndexedDB across reloads.
 * iOS and Android load `create-auth.native.ts` instead.
 */
export function createAuth(app: FirebaseApp): Auth {
  return getAuth(app);
}
