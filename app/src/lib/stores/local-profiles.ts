import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { User } from '@/lib/types';

/**
 * Profiles created by onboarding while the profile feature is mocked: the device stands in for
 * POST /users/me. Keyed by Firebase uid and saved, so a finished onboarding stays finished.
 * With the feature live the API holds profiles and this store is unused.
 */
type LocalProfilesState = {
  profiles: Readonly<Record<string, User>>;
  /** False until the saved profiles have loaded; the profile check waits for it. */
  hydrated: boolean;
  saveProfile: (uid: string, user: User) => void;
  removeProfile: (uid: string) => void;
};

/** Mocked profiles are keyed by Firebase uid; the development guest has none. */
export const GUEST_PROFILE_KEY = 'guest';

export const useLocalProfiles = create<LocalProfilesState>()(
  persist(
    (set) => ({
      profiles: {},
      hydrated: false,
      saveProfile: (uid, user) => set((s) => ({ profiles: { ...s.profiles, [uid]: user } })),
      removeProfile: (uid) =>
        set((s) => {
          const { [uid]: _removed, ...profiles } = s.profiles;
          return { profiles };
        }),
    }),
    {
      name: 'devconnect.local-profiles',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ profiles }) => ({ profiles }),
      onRehydrateStorage: () => () => useLocalProfiles.setState({ hydrated: true }),
    },
  ),
);
