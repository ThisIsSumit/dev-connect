import { useMutation } from '@tanstack/react-query';

import { api, USE_MOCKS } from '@/lib/api';
import {
  deleteFirebaseAccount,
  hasRecentSignIn,
  reauthenticateWithPassword,
  signInMethod,
  signOut,
} from '@/lib/auth';
import { useLocalProfiles } from '@/lib/stores/local-profiles';
import { useRecentSearches } from '@/lib/stores/recent-searches';

import { localProfileKey } from '../../profile/api/profile';

/** GitHub accounts can't re-enter a password: they sign in again instead. */
export class RecentSignInRequiredError extends Error {
  readonly code = 'devconnect/recent-sign-in-required';
  constructor() {
    super('Sign in again to delete your account');
    this.name = 'RecentSignInRequiredError';
  }
}

/**
 * Deletes the account: DELETE /users/me (the profile and everything it owns), then the Firebase
 * account, which signs out. Firebase is checked first (password again, or a recent GitHub
 * sign-in), so it can't refuse after the profile is already gone.
 */
async function deleteAccount({ password }: { password?: string }): Promise<void> {
  const method = signInMethod();
  if (method === 'password') {
    await reauthenticateWithPassword(password ?? '');
  } else if (method === 'github' && !hasRecentSignIn()) {
    throw new RecentSignInRequiredError();
  }

  if (USE_MOCKS.profile) {
    useLocalProfiles.getState().removeProfile(localProfileKey());
  } else {
    await api.delete<void>('/users/me');
  }
  useRecentSearches.getState().clear(localProfileKey());

  if (method === 'none') {
    await signOut();
    return;
  }
  try {
    await deleteFirebaseAccount();
  } catch (error) {
    // The profile is gone; don't leave the user signed in to an account with nothing behind it.
    await signOut();
    throw error;
  }
}

export function useDeleteAccount() {
  return useMutation({ mutationFn: deleteAccount });
}
