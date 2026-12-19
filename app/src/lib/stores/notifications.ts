import { create } from 'zustand';

import type { Notification } from '@/lib/types';

/**
 * Notifications marked read on this device, applied on top of the loaded list so the screen and the
 * Feed bell update at once. With the API live, features/notifications/api also tells the server.
 *
 * Times rather than flags: a post's likes are one notification, which is unread again, with a newer
 * `createdAt`, when someone else likes it.
 */
export type ReadState = {
  /** The `createdAt` each one had when it was read, by id. */
  readAt: Readonly<Record<string, string>>;
  /** "Mark all read": everything up to this `createdAt`. */
  allReadAt: string | null;
};

type NotificationState = ReadState & {
  markRead: (n: Pick<Notification, 'id' | 'createdAt'>) => void;
  markAllRead: (newestCreatedAt: string) => void;
  /** Undo either, when the server rejects it. */
  restore: (before: ReadState) => void;
  /** Another account signed in. */
  reset: () => void;
};

const NONE: ReadState = { readAt: {}, allReadAt: null };

export const useNotificationStore = create<NotificationState>()((set) => ({
  ...NONE,
  markRead: ({ id, createdAt }) => set((s) => ({ readAt: { ...s.readAt, [id]: createdAt } })),
  markAllRead: (allReadAt) => set({ allReadAt }),
  restore: ({ readAt, allReadAt }) => set({ readAt, allReadAt }),
  reset: () => set(NONE),
}));

export function isUnread(n: Notification, { readAt, allReadAt }: ReadState): boolean {
  // The API's times all have the same format, so they compare as text.
  const readUntil = readAt[n.id];
  return (
    !n.read &&
    !(allReadAt !== null && n.createdAt <= allReadAt) &&
    !(readUntil !== undefined && n.createdAt <= readUntil)
  );
}
