import { create } from 'zustand';

import type { Notification } from '@/lib/types';

/**
 * Notifications marked read on this device, applied on top of the loaded list so the screen and the
 * Feed bell update at once. With the API live, features/notifications/api also tells the server.
 */
type NotificationState = {
  readIds: Readonly<Record<string, true>>;
  markRead: (ids: readonly string[]) => void;
  /** Undo `markRead` when the server rejects it. */
  markUnread: (ids: readonly string[]) => void;
};

export const useNotificationStore = create<NotificationState>()((set) => ({
  readIds: {},
  markRead: (ids) =>
    set((s) => ({ readIds: { ...s.readIds, ...Object.fromEntries(ids.map((id) => [id, true])) } })),
  markUnread: (ids) =>
    set((s) => {
      const readIds = { ...s.readIds };
      for (const id of ids) delete readIds[id];
      return { readIds };
    }),
}));

export function isUnread(n: Notification, readIds: Readonly<Record<string, true>>): boolean {
  return !n.read && !readIds[n.id];
}
