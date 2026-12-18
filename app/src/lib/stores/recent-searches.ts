import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const MAX_RECENT_SEARCHES = 10;

/**
 * What was searched for on Discover, newest first. Kept on the device only, per account (the
 * Firebase uid), so people sharing a phone don't see each other's.
 */
type RecentSearchesState = {
  byAccount: Readonly<Record<string, readonly string[]>>;
  /** Adds one, or moves it to the top if it's already there (ignoring case). */
  add: (account: string, query: string) => void;
  remove: (account: string, query: string) => void;
  clear: (account: string) => void;
};

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const useRecentSearches = create<RecentSearchesState>()(
  persist(
    (set) => {
      const update = (
        account: string,
        change: (searches: readonly string[]) => readonly string[],
      ) =>
        set((s) => ({
          byAccount: { ...s.byAccount, [account]: change(s.byAccount[account] ?? []) },
        }));
      return {
        byAccount: {},
        add: (account, query) => {
          const q = query.trim();
          if (!q) return;
          update(account, (searches) =>
            [q, ...searches.filter((s) => !same(s, q))].slice(0, MAX_RECENT_SEARCHES),
          );
        },
        remove: (account, query) =>
          update(account, (searches) => searches.filter((s) => !same(s, query))),
        clear: (account) => update(account, () => []),
      };
    },
    {
      name: 'devconnect.recent-searches',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ byAccount }) => ({ byAccount }),
    },
  ),
);
