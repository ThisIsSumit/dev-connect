import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  ApiError,
  api,
  featureKey,
  featureQueryOptions,
  isApiError,
  useFeatureQuery,
  USE_MOCKS,
} from '@/lib/api';
import { useAuthStore } from '@/lib/stores/auth';
import { useFollowStore } from '@/lib/stores/follow';
import { useLocalProfiles } from '@/lib/stores/local-profiles';
import type { FollowSuggestion, User } from '@/lib/types';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { currentUser as mockMe, users as mockUsers } from '@/mocks';

import { currentUserQueryOptions } from '../../profile/api/profile';
import { isValidHandle, RESERVED_HANDLES } from '../handle';

// Onboarding is the front door to the profile feature, so it follows `USE_MOCKS.profile`: mocked,
// the device plays the API (lib/stores/local-profiles.ts); live, every call below hits the server.

export type HandleAvailability = {
  handle: string;
  available: boolean;
  reason: 'taken' | 'reserved' | null;
};

function mockAvailability(handle: string): HandleAvailability {
  if (RESERVED_HANDLES.has(handle)) return { handle, available: false, reason: 'reserved' };
  const local = Object.values(useLocalProfiles.getState().profiles);
  const taken = [...mockUsers, ...local].some((u) => u.handle.toLowerCase() === handle);
  return taken
    ? { handle, available: false, reason: 'taken' }
    : { handle, available: true, reason: null };
}

const availabilityQuery = (handle: string) =>
  ({
    feature: 'profile',
    key: ['handle', handle],
    mock: () => mockAvailability(handle),
    fetch: (signal: AbortSignal) =>
      api.get<HandleAvailability>(`/handles/${encodeURIComponent(handle)}/available`, { signal }),
    // Someone else may take it any moment: re-check soon, and never restore it from disk.
    persist: false,
    staleTime: 10_000,
  }) as const;

/** What the handle field shows. `unknown`: the check itself failed (the server decides at the end). */
export type AvailabilityState =
  'idle' | 'checking' | 'available' | 'taken' | 'reserved' | 'unknown';

const CHECK_DELAY_MS = 350;

/**
 * GET /handles/:handle/available, live as the user types: once `handle` is valid and has stopped
 * changing for a moment. `confirm` checks right away (for Continue) and resolves null when the
 * check fails.
 */
export function useHandleAvailability(handle: string) {
  const queryClient = useQueryClient();
  const valid = isValidHandle(handle);
  const debounced = useDebouncedValue(handle, CHECK_DELAY_MS);
  const settled = valid && debounced === handle;
  const query = useFeatureQuery<HandleAvailability>({
    ...availabilityQuery(debounced),
    enabled: settled,
  });

  let state: AvailabilityState;
  if (!valid) state = 'idle';
  else if (!settled) state = 'checking';
  else if (query.data) state = query.data.available ? 'available' : (query.data.reason ?? 'taken');
  else if (query.isError) state = 'unknown';
  else state = 'checking';

  const confirm = (value: string): Promise<HandleAvailability | null> =>
    queryClient
      .fetchQuery(featureQueryOptions<HandleAvailability>(availabilityQuery(value)))
      .catch(() => null);

  return { state, confirm };
}

function mockSuggestions(skills: readonly string[]): FollowSuggestion[] {
  const wanted = new Set(skills.map((s) => s.toLowerCase()));
  return mockUsers
    .filter((u) => u.id !== mockMe.id)
    .map((user) => ({ user, shared: user.skills.filter((s) => wanted.has(s.toLowerCase())) }))
    .sort(
      (a, b) =>
        b.shared.length - a.shared.length || b.user.stats.followers - a.user.stats.followers,
    )
    .slice(0, 5)
    .map(({ user, shared }) => ({
      user,
      reason: shared.length
        ? `Also works with ${shared.slice(0, 2).join(' and ')}`
        : 'Popular on DevConnect',
      mutualFollowers: 0,
    }));
}

/** GET /onboarding/suggestions?skills= → up to 5 developers who share the picked skills. */
export function useOnboardingSuggestions(skills: readonly string[], enabled: boolean) {
  const sorted = [...skills].sort();
  return useFeatureQuery<readonly FollowSuggestion[]>({
    feature: 'profile',
    key: ['suggestions', sorted.join(',')],
    mock: () => mockSuggestions(skills),
    fetch: (signal) =>
      api.get<readonly FollowSuggestion[]>('/onboarding/suggestions', {
        query: { skills: sorted.join(',') },
        signal,
      }),
    persist: false,
    staleTime: 60_000,
    enabled,
  });
}

export type NewProfile = {
  handle: string;
  name: string;
  skills: readonly string[];
  openToWork: boolean;
  /** The suggested developers they chose to follow. */
  follow: readonly User[];
};

/** Mocked POST /users/me: saved on the device, with the same handle conflict as the API. */
function createLocalProfile(input: NewProfile): User {
  const uid = useAuthStore.getState().user?.uid;
  if (!uid) throw new ApiError(401, 'UNAUTHORIZED', 'Sign in to continue');
  if (!mockAvailability(input.handle).available) {
    throw new ApiError(409, 'HANDLE_TAKEN', 'That handle is taken. Try another.');
  }
  const user: User = {
    id: `local_${uid}`,
    name: input.name,
    handle: input.handle,
    headline: '',
    openToWork: input.openToWork,
    skills: input.skills,
    stats: { followers: 0, following: input.follow.length, posts: 0 },
    joinedAt: new Date().toISOString(),
  };
  useLocalProfiles.getState().saveProfile(uid, user);
  return user;
}

/** Codes POST /users/me answers when the handle can't be used after all. */
export const HANDLE_CONFLICTS: ReadonlySet<string> = new Set(['HANDLE_TAKEN', 'HANDLE_RESERVED']);

/**
 * POST /users/me: creates the profile and its first follows. On success the profile goes into the
 * GET /users/me cache, which tells the root layout's route guards that onboarding is done.
 */
export function useCreateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: NewProfile): Promise<User> =>
      USE_MOCKS.profile
        ? createLocalProfile(input)
        : api.post<User>('/users/me', {
            handle: input.handle,
            name: input.name,
            skills: input.skills,
            openToWork: input.openToWork,
            follow: input.follow.map((u) => u.handle),
          }),
    onSuccess: async (user, input) => {
      // Follow buttons elsewhere (Discover, profiles) show these as followed straight away.
      const { setFollowing } = useFollowStore.getState();
      for (const followed of input.follow) setFollowing(followed.id, true);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['feed'] }),
        queryClient.invalidateQueries({ queryKey: ['discover'] }),
      ]);
      queryClient.setQueryData(currentUserQueryOptions().queryKey, user);
    },
    onError: async (error) => {
      if (!isApiError(error)) return;
      if (HANDLE_CONFLICTS.has(error.code)) {
        // A cached "available" is now wrong.
        await queryClient.invalidateQueries({ queryKey: featureKey('profile', 'handle') });
      } else if (error.code === 'PROFILE_EXISTS') {
        // Made on another device or an earlier attempt: load it, and the guards move on.
        await queryClient.invalidateQueries({ queryKey: currentUserQueryOptions().queryKey });
      }
    },
  });
}
