import { useQueryClient } from '@tanstack/react-query';
import { onAuthStateChanged } from 'firebase/auth';
import { useEffect } from 'react';

import { queryCachePersister, setAuthTokenProvider, setUnauthorizedHandler } from '@/lib/api';
import { useAuthStore } from '@/lib/stores/auth';
import { useFollowStore } from '@/lib/stores/follow';
import { useNotificationStore } from '@/lib/stores/notifications';
import { useOutbox } from '@/lib/stores/outbox';
import { useProfileImages } from '@/lib/stores/profile-images';
import { useReactionStore } from '@/lib/stores/reactions';

import { signOut, toAuthUser } from './actions';
import { getFirebaseAuth } from './firebase';

/**
 * Starts the auth session. Mount once, inside ApiProvider (the root layout does).
 * - Mirrors Firebase's signed-in user into the auth store: `loading` until the saved session has
 *   been restored, then `signedIn` or `signedOut`.
 * - Gives the API client the user's ID token, and signs out when the API rejects the session.
 * - Drops cached queries, unsent messages, and follows and likes toggled on this device whenever
 *   the user changes, so one account never sees another's data.
 */
export function useAuthSession(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    const auth = getFirebaseAuth();
    setAuthTokenProvider((forceRefresh) => auth?.currentUser?.getIdToken(forceRefresh) ?? null);
    setUnauthorizedHandler(() => void signOut());

    if (!auth) {
      useAuthStore.getState().setUser(null);
      return;
    }

    let previousUid: string | null | undefined;
    return onAuthStateChanged(auth, (user) => {
      const uid = user?.uid ?? null;
      // The first event is the restored session: keep its cache. Any later change is a new user.
      if (previousUid !== undefined && uid !== previousUid) {
        queryClient.clear();
        void queryCachePersister.removeClient();
        useFollowStore.getState().reset();
        useReactionStore.getState().reset();
        useNotificationStore.getState().reset();
        useOutbox.getState().reset();
        useProfileImages.getState().reset();
      }
      previousUid = uid;
      useAuthStore.getState().setUser(user ? toAuthUser(user) : null);
    });
  }, [queryClient]);
}
