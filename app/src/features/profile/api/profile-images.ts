import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';

import { showToast } from '@/components/ui';
import { api, errorMessage, USE_MOCKS } from '@/lib/api';
import { uploadProfileImage } from '@/lib/storage';
import { useAuthStore } from '@/lib/stores/auth';
import { useLocalProfiles } from '@/lib/stores/local-profiles';
import {
  applyProfileImages,
  PROFILE_IMAGE_FIELD,
  type ProfileImageKind,
  useProfileImages,
} from '@/lib/stores/profile-images';
import type { User } from '@/lib/types';

import { pickProfileImage } from '../image';
import {
  currentUserQueryOptions,
  localProfileKey,
  mockCurrentUser,
  refreshProfileCopies,
} from './profile';

const PRELOAD_MS = 5_000;

/** Loads the saved image before it replaces the picked one, so the swap doesn't flicker. */
async function preload(url: string): Promise<void> {
  const loaded = Image.prefetch(url).catch(() => false);
  await Promise.race([loaded, new Promise((resolve) => setTimeout(resolve, PRELOAD_MS))]);
}

const signedInUid = () => useAuthStore.getState().user?.uid;

class AccountChanged extends Error {}

/** Uploads and saves the image at `uri` (null removes it), and returns its URL. */
async function saveImage(kind: ProfileImageKind, uri: string | null): Promise<string | null> {
  if (USE_MOCKS.profile) {
    const me = applyProfileImages(
      mockCurrentUser(),
      kind === 'avatar' ? uri : undefined,
      kind === 'cover' ? uri : undefined,
    );
    useLocalProfiles.getState().saveProfile(localProfileKey(), me);
    return uri;
  }
  const uid = signedInUid();
  const url = uri && (await uploadProfileImage(kind, uri).done).url;
  // Signed out during the upload: the request below would go out as someone else.
  if (signedInUid() !== uid) throw new AccountChanged();
  await api.patch<User>('/users/me', { [PROFILE_IMAGE_FIELD[kind]]: url });
  if (url) await preload(url);
  return url;
}

export type ProfileImage = {
  /** A change is being uploaded or saved. */
  busy: boolean;
  /** Opens the photo library, then saves what's picked. Call it straight from a press. */
  change: () => void;
  remove: () => void;
};

/**
 * Changes your profile photo or cover. The new image shows everywhere at once; if it can't be
 * saved, the old one comes back and a toast says why.
 */
export function useProfileImage(kind: ProfileImageKind): ProfileImage {
  const queryClient = useQueryClient();
  const meKey = currentUserQueryOptions().queryKey;
  const pending = useProfileImages((s) => s.pending[kind]);
  const { start, finish } = useProfileImages.getState();

  const { mutate } = useMutation({
    mutationFn: (uri: string | null) => saveImage(kind, uri),
    onMutate: (uri) => start(kind, uri),
    onSuccess: async (url) => {
      // A refetch that started before the save would land after it with the old image.
      await queryClient.cancelQueries({ queryKey: meKey });
      queryClient.setQueryData<User>(
        meKey,
        (me) => me && { ...me, [PROFILE_IMAGE_FIELD[kind]]: url ?? undefined },
      );
      finish(kind);
      refreshProfileCopies(queryClient);
    },
    onError: (error) => {
      finish(kind);
      if (!(error instanceof AccountChanged)) showToast(errorMessage(error));
    },
  });

  const change = async () => {
    try {
      const uri = await pickProfileImage(kind);
      if (uri) mutate(uri);
    } catch {
      showToast("That image couldn't be opened. Try another one.");
    }
  };

  return {
    busy: pending !== undefined,
    change: () => void change(),
    remove: () => mutate(null),
  };
}
