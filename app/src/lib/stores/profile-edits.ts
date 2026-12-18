import { create } from 'zustand';

import type { User } from '@/lib/types';

/** What Edit profile saves. Empty strings clear a field. */
export type ProfileChanges = {
  name: string;
  bio: string;
  location: string;
  website: string;
  skills: readonly string[];
  openToWork: boolean;
};

/**
 * The profile edit being saved, shown on top of the loaded profile until the save settles (so a
 * refetch mid-save can't flash the old values), and the last edit that failed to save, kept so
 * the user can open it again instead of retyping it.
 */
type ProfileEditsState = {
  pending: ProfileChanges | null;
  failed: { changes: ProfileChanges; message: string } | null;
  start: (changes: ProfileChanges) => void;
  succeed: () => void;
  fail: (changes: ProfileChanges, message: string) => void;
  dismissFailure: () => void;
};

export const useProfileEdits = create<ProfileEditsState>()((set) => ({
  pending: null,
  failed: null,
  start: (changes) => set({ pending: changes, failed: null }),
  succeed: () => set({ pending: null }),
  fail: (changes, message) => set({ pending: null, failed: { changes, message } }),
  dismissFailure: () => set({ failed: null }),
}));

const orUndefined = (value: string) => value.trim() || undefined;

/** The profile with the edit applied, as the server will return it. */
export function applyProfileChanges(user: User, changes: ProfileChanges): User {
  return {
    ...user,
    name: changes.name.trim(),
    bio: orUndefined(changes.bio),
    location: orUndefined(changes.location),
    website: orUndefined(changes.website),
    skills: [...changes.skills],
    openToWork: changes.openToWork,
  };
}

/** The editable fields of a profile, for the form's starting values. */
export function profileChangesOf(user: User): ProfileChanges {
  return {
    name: user.name,
    bio: user.bio ?? '',
    location: user.location ?? '',
    website: user.website ?? '',
    skills: [...user.skills],
    openToWork: Boolean(user.openToWork),
  };
}
