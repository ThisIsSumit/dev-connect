import { create } from 'zustand';

import type { Message } from '@/lib/types';

/**
 * Chat while messages are mocked: what was sent, opened and muted on this device. Live chat is in
 * Firestore. Read either through features/messages/api.
 */
type MockChatState = {
  sent: Readonly<Record<string, readonly Message[]>>;
  opened: Readonly<Record<string, true>>;
  muted: Readonly<Record<string, boolean>>;
  send: (message: Message) => void;
  markOpened: (conversationId: string) => void;
  setMuted: (conversationId: string, muted: boolean) => void;
};

export const useMockChatStore = create<MockChatState>()((set) => ({
  sent: {},
  opened: {},
  muted: {},
  send: (message) =>
    set((s) => ({
      sent: {
        ...s.sent,
        [message.conversationId]: [...(s.sent[message.conversationId] ?? []), message],
      },
    })),
  markOpened: (conversationId) =>
    set((s) =>
      s.opened[conversationId] ? s : { opened: { ...s.opened, [conversationId]: true } },
    ),
  setMuted: (conversationId, muted) =>
    set((s) => ({ muted: { ...s.muted, [conversationId]: muted } })),
}));
