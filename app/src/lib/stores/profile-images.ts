import { create } from 'zustand';

import type { User } from '@/lib/types';

/** The photo and the cover of a profile. */
export type ProfileImageKind = 'avatar' | 'cover';

/** Where each one is on `User`. */
export const PROFILE_IMAGE_FIELD = { avatar: 'avatarUrl', cover: 'coverUrl' } as const;

/** A change on its way to the API: the picked image on this device, or null to remove it. */
export type PendingProfileImage = { uri: string | null };

type PendingProfileImages = Partial<Record<ProfileImageKind, PendingProfileImage>>;

/** Images being saved, shown on top of the loaded profile until then (see useProfileImage). */
type ProfileImagesState = {
  pending: PendingProfileImages;
  start: (kind: ProfileImageKind, uri: string | null) => void;
  finish: (kind: ProfileImageKind) => void;
  reset: () => void;
};

export const useProfileImages = create<ProfileImagesState>()((set) => ({
  pending: {},
  start: (kind, uri) => set((s) => ({ pending: { ...s.pending, [kind]: { uri } } })),
  finish: (kind) => set((s) => ({ pending: { ...s.pending, [kind]: undefined } })),
  reset: () => set({ pending: {} }),
}));

/** The profile with the images being saved. */
export function applyProfileImages(
  user: User,
  avatar: string | null | undefined,
  cover: string | null | undefined,
): User {
  if (avatar === undefined && cover === undefined) return user;
  return {
    ...user,
    ...(avatar === undefined ? {} : { avatarUrl: avatar ?? undefined }),
    ...(cover === undefined ? {} : { coverUrl: cover ?? undefined }),
  };
}
