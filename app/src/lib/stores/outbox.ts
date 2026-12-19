import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { MessageContent } from '@/lib/chat';

/** A message on its way to Firestore. Its id is the one it will have there. */
export type OutboxItem = {
  id: string;
  conversationId: string;
  from: string;
  to: string;
  /** An image's `imageUrl` stays empty until it has uploaded. */
  content: MessageContent;
  /** The picked image on this device. */
  localUri?: string;
  /** The finished upload's name, to delete it if the message is given up. */
  uploadPath?: string;
  createdAt: string;
  status: 'sending' | 'failed';
};

/**
 * Messages the server hasn't confirmed yet. Saved, so one that was cut off by closing the app is
 * still there (as failed) to send again. Sending itself is in features/messages/api/outbox.ts.
 */
type OutboxState = {
  items: readonly OutboxItem[];
  /** Images sent from this device, by message id: shown without downloading them again. */
  localImages: Readonly<Record<string, string>>;
  add: (item: OutboxItem) => void;
  update: (id: string, changes: Partial<OutboxItem>) => void;
  remove: (...ids: readonly string[]) => void;
  /** Another account signed in: these are not its messages. */
  reset: () => void;
};

export const useOutbox = create<OutboxState>()(
  persist(
    (set) => ({
      items: [],
      localImages: {},
      add: (item) =>
        set((s) => ({
          items: [...s.items, item],
          localImages: item.localUri
            ? { ...s.localImages, [item.id]: item.localUri }
            : s.localImages,
        })),
      update: (id, changes) =>
        set((s) => ({ items: s.items.map((i) => (i.id === id ? { ...i, ...changes } : i)) })),
      remove: (...ids) => set((s) => ({ items: s.items.filter((i) => !ids.includes(i.id)) })),
      reset: () => set({ items: [], localImages: {} }),
    }),
    {
      name: 'devconnect.outbox',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ items }) => ({ items }),
      // Nothing from the last run is still being sent, and something may have been sent since.
      merge: (saved, current) => ({
        ...current,
        items: [
          ...((saved as Partial<OutboxState> | undefined)?.items ?? []).map((item) => ({
            ...item,
            status: 'failed' as const,
          })),
          ...current.items,
        ],
      }),
    },
  ),
);
