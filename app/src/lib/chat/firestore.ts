import { connectFirestoreEmulator, type Firestore, getFirestore } from 'firebase/firestore';

import { firestoreEmulatorHost } from '@/lib/auth/config';
import { getFirebaseAuth } from '@/lib/auth/firebase';

let instance: Firestore | null | undefined;

/**
 * Firestore, created on first use and signed in with the app's Firebase account. Null when
 * Firebase isn't configured.
 */
export function getChatDb(): Firestore | null {
  if (instance !== undefined) return instance;
  // Auth comes first: it has to be created with its own storage before anything else asks for it.
  const auth = getFirebaseAuth();
  if (!auth) return (instance = null);

  const db = getFirestore(auth.app);
  const [host, port] = firestoreEmulatorHost?.split(':') ?? [];
  if (host && port) {
    try {
      connectFirestoreEmulator(db, host, Number(port));
    } catch {
      // Already connected (Fast Refresh): the existing connection stays.
    }
  }
  return (instance = db);
}
