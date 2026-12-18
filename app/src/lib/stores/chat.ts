import { create } from 'zustand';

import type { Message } from '@/lib/types';
import { currentUser } from '@/mocks';

/**
 * Chat state kept on the device: conversations opened (clears their unread badge at once) and, while
 * messages are mocked, the messages sent. Read it through features/messages/api.
 */
type ChatState = {
  sent: Readonly<Record<string, readonly Message[]>>;
  opened: Readonly<Record<string, true>>;
  /** Mock mode only: with the API live, sending goes through useSendMessage. */
  sendLocal: (conversationId: string, body: string) => void;
  markOpened: (conversationId: string) => void;
};

export const useChatStore = create<ChatState>()((set) => ({
  sent: {},
  opened: {},
  sendLocal: (conversationId, body) => {
    const message: Message = {
      id: `local_${Date.now()}`,
      conversationId,
      senderId: currentUser.id,
      body,
      sentAt: new Date().toISOString(),
    };
    set((s) => ({
      sent: { ...s.sent, [conversationId]: [...(s.sent[conversationId] ?? []), message] },
    }));
  },
  markOpened: (conversationId) =>
    set((s) =>
      s.opened[conversationId] ? s : { opened: { ...s.opened, [conversationId]: true } },
    ),
}));
