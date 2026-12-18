import { useQuery } from '@tanstack/react-query';

import { isApiError, USE_MOCKS } from '@/lib/api';
import { useAuthStore } from '@/lib/stores/auth';
import { useLocalProfiles } from '@/lib/stores/local-profiles';
import type { User } from '@/lib/types';

import { currentUserQueryOptions, fetchCurrentUser } from '../../profile/api/profile';

/**
 * Whether the signed-in account has a DevConnect profile yet.
 * - `loading`: still finding out (the splash screen stays up).
 * - `missing`: signed in, no profile: onboarding.
 * - `ready`: has one, or there's nothing to check (signed out, guest mode).
 * - `error`: couldn't ask the API and nothing is cached.
 */
export type ProfileStatus = 'loading' | 'missing' | 'ready' | 'error';

/** Used by the root layout's route guards. */
export function useProfileStatus(): { status: ProfileStatus; error: unknown; retry: () => void } {
  const uid = useAuthStore((s) => s.user?.uid ?? null);
  const guest = useAuthStore((s) => s.guest);
  const hydrated = useLocalProfiles((s) => s.hydrated);
  const hasLocalProfile = useLocalProfiles((s) => (uid ? uid in s.profiles : false));

  const live = !USE_MOCKS.profile;
  const checking = uid !== null && !guest;
  // Live: GET /users/me, sharing useCurrentUser's cache entry (persisted, so a known profile shows
  // the app straight away, even offline). Mocked: a placeholder that never runs, so the mock
  // profile query is first created by useCurrentUser, once the saved profiles have loaded.
  const query = useQuery<User | null>({
    queryKey: live ? currentUserQueryOptions().queryKey : ['profile-status', 'mocked'],
    queryFn: ({ signal }) => (live ? fetchCurrentUser(signal) : null),
    enabled: live && checking,
    meta: { persist: live },
  });

  const retry = () => void query.refetch();
  if (!checking) return { status: 'ready', error: null, retry };
  if (!live) {
    const status = !hydrated ? 'loading' : hasLocalProfile ? 'ready' : 'missing';
    return { status, error: null, retry };
  }
  if (isApiError(query.error) && query.error.code === 'PROFILE_REQUIRED') {
    return { status: 'missing', error: null, retry };
  }
  if (query.data) return { status: 'ready', error: null, retry };
  if (query.isError) return { status: 'error', error: query.error, retry };
  return { status: 'loading', error: null, retry };
}
