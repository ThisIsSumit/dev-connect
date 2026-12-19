import { useEffect } from 'react';

import { useMockChatStore } from '@/lib/stores/chat';
import type { Conversation, Message, User } from '@/lib/types';
import {
  conversations,
  currentUser,
  getConversation,
  getMessages,
  previewOf,
  users,
} from '@/mocks';

import { contentFields } from './convert';
import { type RepoLookup, withRepoCard } from './repo-link';
import type { Chat, ChatState, Draft, Inbox, Thread } from './types';

const NO_MESSAGES: readonly Message[] = [];
const nothing = () => undefined;

/** Starts the id of a chat with someone who has no mock conversation; their user id follows. */
const NEW_CHAT = 'new_';

const participantOf = (id: string): User | undefined =>
  getConversation(id)?.participant ?? users.find((u) => NEW_CHAT + u.id === id);

export function mockChatIdWith(user: User): string | null {
  const existing = conversations.find((c) => c.participant.id === user.id);
  if (existing) return existing.id;
  const known = user.id !== currentUser.id && users.some((u) => u.id === user.id);
  return known ? NEW_CHAT + user.id : null;
}

/** The mock conversations with this device's messages, reads and mutes, newest first. */
export function useMockInbox(): Inbox {
  const { sent, opened, muted } = useMockChatStore();
  const started = Object.keys(sent).filter((id) => !getConversation(id));
  const inbox = [...conversations.map((c) => c.id), ...started]
    .flatMap((id): Conversation[] => {
      const base = getConversation(id);
      const last = sent[id]?.at(-1);
      const participant = participantOf(id);
      const lastMessage = last ? previewOf(last) : base?.lastMessage;
      const updatedAt = last?.sentAt ?? base?.updatedAt;
      if (!participant || !lastMessage || !updatedAt) return [];
      return [
        {
          id,
          participant,
          lastMessage,
          updatedAt,
          unreadCount: opened[id] ? 0 : (base?.unreadCount ?? 0),
          isTyping: base?.isTyping,
          muted: muted[id],
        },
      ];
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return { status: 'success', retry: nothing, inbox };
}

export function useMockUnreadTotal(): number {
  const { inbox } = useMockInbox();
  return inbox.reduce((sum, c) => (c.muted ? sum : sum + c.unreadCount), 0);
}

export function useMockChat(id: string): ChatState {
  const { inbox } = useMockInbox();
  const participant = participantOf(id);
  if (!participant) return { status: 'success', chat: null, retry: nothing };
  const conversation = inbox.find((c) => c.id === id);
  const seenAt = getMessages(id)
    .map((m) => (m.senderId === currentUser.id ? (m.readAt ?? '') : ''))
    .sort()
    .at(-1);
  return {
    status: 'success',
    retry: nothing,
    chat: {
      id,
      myId: currentUser.id,
      participant,
      started: conversation !== undefined,
      unreadCount: conversation?.unreadCount ?? 0,
      lastMessageId: conversation?.lastMessage.id,
      isTyping: Boolean(conversation?.isTyping),
      seenAt: seenAt || undefined,
    },
  };
}

export function useMockThread(id: string): Thread {
  const sent = useMockChatStore((s) => s.sent[id] ?? NO_MESSAGES);
  return {
    status: 'success',
    retry: nothing,
    messages: [...getMessages(id), ...sent],
    hasOlder: false,
    loadingOlder: false,
    loadOlder: nothing,
  };
}

let sentCount = 0;

export function sendMock(chat: Chat, { content, localUri }: Draft, lookup: RepoLookup): void {
  const add = (c: Draft['content']) =>
    useMockChatStore.getState().send({
      id: `local_${++sentCount}`,
      conversationId: chat.id,
      senderId: chat.myId,
      ...contentFields(c, localUri),
      sentAt: new Date().toISOString(),
    });
  if (content.type === 'text') void withRepoCard(content, lookup).then(add);
  else add(content);
}

export function useMockMarkRead({ id }: Chat, visible: boolean): void {
  useEffect(() => {
    if (visible) useMockChatStore.getState().markOpened(id);
  }, [id, visible]);
}
