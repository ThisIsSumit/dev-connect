/** One message as the thread keeps it. `pending` until the server has confirmed it. */
export type Entry<T> = { id: string; pending: boolean; value: T };

/**
 * A thread: a live window on the newest messages, and the older ones loaded page by page. Both
 * newest first. Older pages aren't listened to; messages only change while they're new.
 */
export type ThreadState<T> = {
  window: readonly Entry<T>[];
  older: readonly Entry<T>[];
  hasOlder: boolean;
  /** Whether the server has answered. Before that the window is what this device remembers. */
  synced: boolean;
};

export const EMPTY_THREAD: ThreadState<never> = {
  window: [],
  older: [],
  hasOlder: false,
  synced: false,
};

/** The listener fired: `next` is the newest `pageSize` messages now. */
export function applyWindow<T>(
  state: ThreadState<T>,
  next: readonly Entry<T>[],
  { fromCache, pageSize }: { fromCache: boolean; pageSize: number },
): ThreadState<T> {
  if (!state.synced) {
    return {
      window: next,
      older: [],
      hasOlder: !fromCache && next.length >= pageSize,
      synced: !fromCache,
    };
  }

  const ids = new Set(next.map((e) => e.id));
  const known = state.window.filter((e) => !e.pending);
  const lastShared = known.map((e) => ids.has(e.id)).lastIndexOf(true);
  if (known.length > 0 && lastShared === -1) {
    // So much arrived while disconnected that the windows don't touch. Start over from the new
    // one; the gap loads as older pages.
    return { window: next, older: [], hasOlder: true, synced: true };
  }

  // New messages pushed these out of the window.
  const pushedOut = known.slice(lastShared + 1);
  return {
    ...state,
    window: next,
    // A message comes back into the window when a newer one turns out not to be sent.
    older: [...pushedOut, ...state.older].filter((e) => !ids.has(e.id)),
  };
}

/** A page of older messages loaded. Ignored if the thread started over meanwhile. */
export function applyOlder<T>(
  state: ThreadState<T>,
  page: readonly Entry<T>[],
  { after, pageSize }: { after: string; pageSize: number },
): ThreadState<T> {
  if (oldest(state)?.id !== after) return state;
  return { ...state, older: [...state.older, ...page], hasOlder: page.length >= pageSize };
}

export function oldest<T>(state: ThreadState<T>): Entry<T> | undefined {
  return state.older[state.older.length - 1] ?? state.window[state.window.length - 1];
}
