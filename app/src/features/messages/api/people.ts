import { useQueries } from '@tanstack/react-query';

import { api, featureKey } from '@/lib/api';
import type { User } from '@/lib/types';

import { placeholderUser } from './convert';

const STALE_MS = 5 * 60_000;
/** The API's limit for one request. */
const MAX_UIDS = 50;

type Waiting = { uid: string; resolve: (user: User | null) => void; reject: (e: unknown) => void };
let waiting: Waiting[] = [];

async function loadWaiting(): Promise<void> {
  const batch = waiting;
  waiting = [];
  for (let i = 0; i < batch.length; i += MAX_UIDS) {
    const part = batch.slice(i, i + MAX_UIDS);
    const uids = part.map((w) => encodeURIComponent(w.uid)).join(',');
    try {
      const people = await api.get<readonly User[]>(`/users/by-uid?uids=${uids}`);
      const byUid = new Map(people.map((p) => [p.uid, p]));
      for (const w of part) w.resolve(byUid.get(w.uid) ?? null);
    } catch (error) {
      for (const w of part) w.reject(error);
    }
  }
}

/** GET /users/by-uid, with everyone asked for in the same moment in one request. */
function loadPerson(uid: string): Promise<User | null> {
  return new Promise((resolve, reject) => {
    if (waiting.length === 0) setTimeout(() => void loadWaiting(), 0);
    waiting.push({ uid, resolve, reject });
  });
}

export type People = {
  /** Missing while loading. Someone whose account is gone has a placeholder without a handle. */
  byUid: ReadonlyMap<string, User>;
  /** Set when nobody could be loaded. */
  error: unknown;
  retry: () => void;
};

/** The profiles behind Firebase uids, cached one by one. */
export function usePeople(uids: readonly string[]): People {
  return useQueries({
    queries: uids.map((uid) => ({
      queryKey: featureKey('messages', 'person', uid),
      queryFn: () => loadPerson(uid),
      staleTime: STALE_MS,
    })),
    combine: (results) => {
      const byUid = new Map<string, User>();
      const failed = results.some((r) => r.data !== undefined)
        ? undefined
        : results.find((r) => r.isError);
      results.forEach((result, i) => {
        const uid = uids[i];
        if (uid === undefined) return;
        if (result.data) byUid.set(uid, result.data);
        else if (result.data === null) byUid.set(uid, placeholderUser(uid, 'Deleted account'));
        else if (result.isError && !failed) byUid.set(uid, placeholderUser(uid, 'Unknown person'));
      });
      return {
        byUid,
        error: failed?.error,
        retry: () => results.forEach((r) => void (r.isError && r.refetch())),
      };
    },
  });
}
