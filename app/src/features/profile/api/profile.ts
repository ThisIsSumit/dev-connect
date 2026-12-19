import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import type { ContributionLevel } from '@/components/ui';
import {
  api,
  errorMessage,
  featureKey,
  featureQueryOptions,
  isApiError,
  useFeatureInfiniteQuery,
  useFeatureQuery,
  USE_MOCKS,
} from '@/lib/api';
import { useAuthStore } from '@/lib/stores/auth';
import { GUEST_PROFILE_KEY, useLocalProfiles } from '@/lib/stores/local-profiles';
import {
  applyProfileChanges,
  type ProfileChanges,
  useProfileEdits,
} from '@/lib/stores/profile-edits';
import { applyProfileImages, useProfileImages } from '@/lib/stores/profile-images';
import type { Page, Post, Repo, User } from '@/lib/types';
import { allRepos, currentUser, getContributions, getUserByHandle, posts } from '@/mocks';

export type Contributions = { levels: readonly ContributionLevel[]; total: number };

/** Resolve a 404 as `null` ("no such user"), so screens can tell it from a failed request. */
function nullIfNotFound<T>(request: Promise<T>): Promise<T | null> {
  return request.catch((error: unknown) => {
    if (isApiError(error) && error.status === 404) return null;
    throw error;
  });
}

const userPath = (handle: string) => `/users/${encodeURIComponent(handle)}`;

/** Where a mocked profile is saved: the Firebase uid, or the development guest's key. */
export const localProfileKey = () => useAuthStore.getState().user?.uid ?? GUEST_PROFILE_KEY;

/** Mocked: the profile onboarding (or Edit profile) saved for this account, else mock Alex. */
export function mockCurrentUser(): User {
  return useLocalProfiles.getState().profiles[localProfileKey()] ?? currentUser;
}

function mockUserByHandle(handle: string): User | null {
  const local = Object.values(useLocalProfiles.getState().profiles).find(
    (u) => u.handle === handle,
  );
  return getUserByHandle(handle) ?? local ?? null;
}

/** GET /users/me. 403 PROFILE_REQUIRED means "no profile yet". */
export const fetchCurrentUser = (signal?: AbortSignal) => api.get<User>('/users/me', { signal });

const currentUserQuery = {
  feature: 'profile',
  key: ['me'],
  mock: mockCurrentUser,
  fetch: fetchCurrentUser,
} as const;

/** useCurrentUser's query options, e.g. to write the new profile into its cache. */
export const currentUserQueryOptions = () => featureQueryOptions<User>(currentUserQuery);

/**
 * GET /users/me → the signed-in user's full profile, with edits that are still saving applied on
 * top (see useUpdateProfile and useProfileImage).
 */
export function useCurrentUser() {
  const query = useFeatureQuery<User>(currentUserQuery);
  const pending = useProfileEdits((s) => s.pending);
  const avatar = useProfileImages((s) => s.pending.avatar?.uri);
  const cover = useProfileImages((s) => s.pending.cover?.uri);
  const data = useMemo(() => {
    if (!query.data) return query.data;
    const edited = pending ? applyProfileChanges(query.data, pending) : query.data;
    return applyProfileImages(edited, avatar, cover);
  }, [query.data, pending, avatar, cover]);
  return data === query.data ? query : ({ ...query, data } as typeof query);
}

/** Reloads your profile wherever else it's shown: by handle, on posts and comments, in people lists. */
export function refreshProfileCopies(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: currentUserQueryOptions().queryKey });
  void queryClient.invalidateQueries({ queryKey: featureKey('profile', 'user') });
  void queryClient.invalidateQueries({ queryKey: featureKey('profile', 'posts') });
  for (const feature of ['feed', 'posts', 'discover', 'social'] as const) {
    void queryClient.invalidateQueries({ queryKey: featureKey(feature) });
  }
}

/**
 * PATCH /users/me, optimistically: the edit shows at once (useProfileEdits.pending) and the
 * screen can close before the request ends. On failure the profile reverts and the edit is kept
 * in useProfileEdits.failed, so the Profile tab can offer to open it again.
 */
export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const meKey = currentUserQueryOptions().queryKey;
  return useMutation({
    mutationFn: async (changes: ProfileChanges): Promise<User> => {
      if (!USE_MOCKS.profile) {
        return api.patch<User>('/users/me', {
          name: changes.name.trim(),
          bio: changes.bio.trim(),
          location: changes.location.trim(),
          website: changes.website.trim(),
          skills: changes.skills,
          openToWork: changes.openToWork,
        });
      }
      const current = queryClient.getQueryData<User>(meKey) ?? mockCurrentUser();
      const saved = applyProfileChanges(current, changes);
      useLocalProfiles.getState().saveProfile(localProfileKey(), saved);
      return saved;
    },
    onMutate: async (changes) => {
      // A refetch that started before the save would land after it with the old profile.
      await queryClient.cancelQueries({ queryKey: meKey });
      useProfileEdits.getState().start(changes);
    },
    onSuccess: (user) => {
      queryClient.setQueryData(meKey, user);
      useProfileEdits.getState().succeed();
      refreshProfileCopies(queryClient);
    },
    onError: (error, changes) => {
      useProfileEdits.getState().fail(changes, errorMessage(error));
    },
  });
}

/** GET /users/:handle → User, or null when there's no such handle. */
export function useUser(handle: string) {
  return useFeatureQuery<User | null>({
    feature: 'profile',
    key: ['user', handle],
    mock: () => mockUserByHandle(handle),
    fetch: (signal) => nullIfNotFound(api.get<User>(userPath(handle), { signal })),
  });
}

/** GET /users/:handle/posts?cursor= → Page<Post>, newest first. */
export function useUserPosts(handle: string) {
  return useFeatureInfiniteQuery<Post>({
    feature: 'profile',
    key: ['posts', handle],
    mock: () => posts.filter((p) => p.author.handle === handle),
    fetch: (cursor, signal) =>
      api.get<Page<Post>>(`${userPath(handle)}/posts`, { query: { cursor }, signal }),
  });
}

/** GET /users/:handle/repos → Repo[] (the Projects tab). */
export function useUserRepos(handle: string) {
  return useFeatureQuery<readonly Repo[]>({
    feature: 'profile',
    key: ['repos', handle],
    mock: () => allRepos.filter((r) => r.owner === handle),
    fetch: (signal) => api.get<readonly Repo[]>(`${userPath(handle)}/repos`, { signal }),
  });
}

/** GET /users/:handle/activity: one count and one level per day, oldest first. */
type Activity = {
  from: string;
  to: string;
  counts: readonly number[];
  levels: readonly ContributionLevel[];
  total: number;
};

/** The device's time zone, so "today" on the graph is the user's today. */
function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/**
 * The contribution graph: 20 weeks × 7 days, oldest first (the graph's column-major order), as
 * levels 0–4, and the total. It's their GitHub graph if they sign in with GitHub, and otherwise
 * their posts, comments and likes here.
 */
export function useContributions(user: User) {
  const tz = deviceTimeZone();
  return useFeatureQuery<Contributions>({
    feature: 'profile',
    key: ['contributions', user.handle, tz],
    mock: () => getContributions(user.id),
    fetch: async (signal) => {
      const activity = await api.get<Activity>(`${userPath(user.handle)}/activity`, {
        query: { tz },
        signal,
      });
      return { levels: activity.levels, total: activity.total };
    },
  });
}
