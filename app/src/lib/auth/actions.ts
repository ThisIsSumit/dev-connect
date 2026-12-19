import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  GithubAuthProvider,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';

import { goOffline } from '@/lib/chat/presence';
import { unregisterFromPush } from '@/lib/push';
import { useAuthStore, type AuthUser } from '@/lib/stores/auth';

import { getFirebaseAuth, requireFirebaseAuth } from './firebase';

export function toAuthUser(user: User): AuthUser {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    emailVerified: user.emailVerified,
    providerIds: user.providerData.map((p) => p.providerId),
  };
}

/*
 * These only talk to Firebase. The session listener (session.ts) sees the result and updates the
 * store, and the root layout's route guards then move the user in or out of the (auth) screens.
 */

export async function signInWithEmail(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(requireFirebaseAuth(), email.trim(), password);
}

export async function createAccount(name: string, email: string, password: string): Promise<void> {
  const auth = requireFirebaseAuth();
  const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(user, { displayName: name.trim() });
  // The listener already fired without the name; publish the updated user.
  useAuthStore.getState().setUser(toAuthUser(user));
}

/**
 * Sends the reset email. With Firebase's email enumeration protection (on by default) this also
 * succeeds for unknown addresses, so the screen never reveals whether an account exists.
 */
export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(requireFirebaseAuth(), email.trim());
}

/** Signs in with a GitHub access token (from the code exchange on the API). */
export async function signInWithGitHubToken(accessToken: string): Promise<void> {
  await signInWithCredential(requireFirebaseAuth(), GithubAuthProvider.credential(accessToken));
}

let signingOut: Promise<void> | undefined;

/** Signs out of Firebase, or leaves the development guest mode. */
export function signOut(): Promise<void> {
  // Once at a time: the API refusing the goodbyes below would ask for another.
  signingOut ??= leave().finally(() => {
    signingOut = undefined;
  });
  return signingOut;
}

async function leave(): Promise<void> {
  const { guest, leaveGuest } = useAuthStore.getState();
  if (guest) {
    leaveGuest();
    return;
  }
  const auth = getFirebaseAuth();
  if (!auth) return;
  await Promise.all([goOffline(), unregisterFromPush()]);
  await firebaseSignOut(auth);
}

/**
 * Firebase only deletes an account (and does other sensitive things) within about five minutes
 * of signing in. A little less here, so the check never passes a moment before Firebase refuses.
 */
const RECENT_SIGN_IN_MS = 4 * 60_000;

/** How the signed-in account proves who it is: a password, GitHub, or neither (guest). */
export type SignInMethod = 'password' | 'github' | 'none';

export function signInMethod(): SignInMethod {
  const providers = useAuthStore.getState().user?.providerIds ?? [];
  if (providers.includes('password')) return 'password';
  if (providers.includes('github.com')) return 'github';
  return 'none';
}

/** Whether the current Firebase session started recently enough to delete the account. */
export function hasRecentSignIn(now = Date.now()): boolean {
  const signedInAt = getFirebaseAuth()?.currentUser?.metadata.lastSignInTime;
  return signedInAt ? now - new Date(signedInAt).getTime() < RECENT_SIGN_IN_MS : false;
}

/** Proves the password again, which restarts Firebase's five-minute window. */
export async function reauthenticateWithPassword(password: string): Promise<void> {
  const user = requireFirebaseAuth().currentUser;
  if (!user?.email) throw new Error('No signed-in email account');
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
}

/** Deletes the Firebase account, which also signs out. */
export async function deleteFirebaseAccount(): Promise<void> {
  const user = requireFirebaseAuth().currentUser;
  if (!user) return;
  await Promise.all([goOffline(), unregisterFromPush()]);
  await deleteUser(user);
}
