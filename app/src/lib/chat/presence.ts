import { USE_MOCKS } from '@/lib/api/config';
import { getFirebaseAuth } from '@/lib/auth/firebase';

import { getChatDb } from './firestore';
import { setStatus } from './writes';

const GIVE_UP_MS = 1_500;

/** Tells others whether you have the app open. Best effort: it never throws. */
export async function reportStatus(online: boolean): Promise<void> {
  const uid = USE_MOCKS.messages ? undefined : getFirebaseAuth()?.currentUser?.uid;
  const db = uid ? getChatDb() : null;
  if (!uid || !db) return;
  try {
    await setStatus(db, uid, online);
  } catch (error) {
    if (__DEV__) console.warn('Reporting your status failed', error);
  }
}

/** For signing out: goes offline while still allowed to, without waiting long for a bad network. */
export async function goOffline(): Promise<void> {
  await Promise.race([
    reportStatus(false),
    new Promise<void>((resolve) => setTimeout(resolve, GIVE_UP_MS)),
  ]);
}
