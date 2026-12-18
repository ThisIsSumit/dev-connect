import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Post } from '@/lib/types';

/** Kept per account; older ones drop off (the API has them once it's live). */
const MAX_PER_ACCOUNT = 50;

/**
 * Posts written on this device, newest first, per account. Feed and profile lists show them on
 * top of what they load, so a new post appears at once. features/post/api/posts.ts adds one as
 * `sending`, swaps in the API's copy when POST /posts succeeds, and removes it if it fails.
 * While posts are mocked this is where they live, so sent ones are saved across launches.
 */
type LocalPostsState = {
  byAccount: Readonly<Record<string, readonly Post[]>>;
  /** Ids still being sent. Not saved: a post interrupted by a restart is dropped. */
  sending: Readonly<Record<string, true>>;
  add: (account: string, post: Post) => void;
  replace: (account: string, id: string, post: Post) => void;
  remove: (account: string, id: string) => void;
};

export const useLocalPostsStore = create<LocalPostsState>()(
  persist(
    (set) => ({
      byAccount: {},
      sending: {},
      add: (account, post) =>
        set((s) => ({
          byAccount: {
            ...s.byAccount,
            [account]: [post, ...(s.byAccount[account] ?? [])].slice(0, MAX_PER_ACCOUNT),
          },
          sending: { ...s.sending, [post.id]: true },
        })),
      replace: (account, id, post) =>
        set((s) => {
          const { [id]: _sent, ...sending } = s.sending;
          return {
            byAccount: {
              ...s.byAccount,
              [account]: (s.byAccount[account] ?? []).map((p) => (p.id === id ? post : p)),
            },
            sending,
          };
        }),
      remove: (account, id) =>
        set((s) => {
          const { [id]: _removed, ...sending } = s.sending;
          return {
            byAccount: {
              ...s.byAccount,
              [account]: (s.byAccount[account] ?? []).filter((p) => p.id !== id),
            },
            sending,
          };
        }),
    }),
    {
      name: 'devconnect.local-posts',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ byAccount, sending }) => ({
        byAccount: Object.fromEntries(
          Object.entries(byAccount).map(([account, posts]) => [
            account,
            posts.filter((p) => !sending[p.id]),
          ]),
        ),
      }),
    },
  ),
);

/** `local` first (minus any the list already has), then `loaded`. */
export function withLocalPosts(local: readonly Post[], loaded: readonly Post[]): Post[] {
  const ids = new Set(loaded.map((p) => p.id));
  return [...local.filter((p) => !ids.has(p.id)), ...loaded];
}
