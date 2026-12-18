import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { api, featureKey, isApiError, USE_MOCKS, useFeatureQuery } from '@/lib/api';
import { useChatStore } from '@/lib/stores/chat';
import type { Conversation, Message } from '@/lib/types';
import { conversations, getConversation, getMessages } from '@/mocks';

import { useCurrentUser } from '../../profile/api/profile';

const NO_MESSAGES: readonly Message[] = [];
const NO_CONVERSATIONS: readonly Conversation[] = [];

const conversationPath = (id: string) => `/conversations/${encodeURIComponent(id)}`;

/** GET /conversations → Conversation[]. */
export function useConversations() {
  return useFeatureQuery<readonly Conversation[]>({
    feature: 'messages',
    key: ['conversations'],
    mock: () => conversations,
    fetch: (signal) => api.get<readonly Conversation[]>('/conversations', { signal }),
  });
}

/** GET /conversations/:id → Conversation, or null when it doesn't exist. */
export function useConversation(id: string) {
  return useFeatureQuery<Conversation | null>({
    feature: 'messages',
    key: ['conversation', id],
    mock: () => getConversation(id) ?? null,
    fetch: (signal) =>
      api.get<Conversation>(conversationPath(id), { signal }).catch((error: unknown) => {
        if (isApiError(error) && error.status === 404) return null;
        throw error;
      }),
  });
}

/** GET /conversations/:id/messages → Message[], oldest first. */
export function useMessages(conversationId: string) {
  return useFeatureQuery<readonly Message[]>({
    feature: 'messages',
    key: ['messages', conversationId],
    mock: () => getMessages(conversationId),
    fetch: (signal) =>
      api.get<readonly Message[]>(`${conversationPath(conversationId)}/messages`, { signal }),
  });
}

/** A conversation with this device's sends and reads applied (last message, unread count, time). */
function applyLocal(
  conversation: Conversation,
  sent: Readonly<Record<string, readonly Message[]>>,
  opened: Readonly<Record<string, true>>,
): Conversation {
  const mine = sent[conversation.id] ?? NO_MESSAGES;
  const last = mine[mine.length - 1];
  return {
    ...conversation,
    lastMessage: last ?? conversation.lastMessage,
    updatedAt: last?.sentAt ?? conversation.updatedAt,
    unreadCount: opened[conversation.id] ? 0 : conversation.unreadCount,
  };
}

/** The inbox: conversations with local changes applied, most recently active first. */
export function useInbox() {
  const query = useConversations();
  const sent = useChatStore((s) => s.sent);
  const opened = useChatStore((s) => s.opened);
  const inbox = (query.data ?? NO_CONVERSATIONS)
    .map((c) => applyLocal(c, sent, opened))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return { ...query, inbox };
}

/** For the Messages tab badge. */
export function useTotalUnreadMessages(): number {
  const { data } = useConversations();
  const opened = useChatStore((s) => s.opened);
  return (data ?? NO_CONVERSATIONS).reduce((sum, c) => sum + (opened[c.id] ? 0 : c.unreadCount), 0);
}

/** Loaded history plus messages sent from this device while mocked, oldest first. */
export function useConversationMessages(conversationId: string): readonly Message[] {
  const { data } = useMessages(conversationId);
  const sent = useChatStore((s) => s.sent[conversationId] ?? NO_MESSAGES);
  const history = data ?? NO_MESSAGES;
  return sent.length ? [...history, ...sent] : history;
}

/**
 * POST /conversations/:id/messages { body } → Message.
 * Live: shows the message at once, rolls it back if the request fails, then refetches.
 */
export function useSendMessage(conversationId: string) {
  const queryClient = useQueryClient();
  const sendLocal = useChatStore((s) => s.sendLocal);
  const me = useCurrentUser().data;
  const messagesKey = featureKey('messages', 'messages', conversationId);

  const mutation = useMutation({
    mutationFn: (body: string) =>
      api.post<Message>(`${conversationPath(conversationId)}/messages`, { body }),
    onMutate: async (body) => {
      await queryClient.cancelQueries({ queryKey: messagesKey });
      const previous = queryClient.getQueryData<readonly Message[]>(messagesKey);
      const pending: Message = {
        id: `pending_${Date.now()}`,
        conversationId,
        senderId: me?.id ?? '',
        body,
        sentAt: new Date().toISOString(),
      };
      queryClient.setQueryData<readonly Message[]>(messagesKey, (old) => [
        ...(old ?? NO_MESSAGES),
        pending,
      ]);
      return { previous };
    },
    onError: (_error, _body, context) => {
      queryClient.setQueryData(messagesKey, context?.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['messages'] }),
  });

  return {
    send: (body: string) =>
      USE_MOCKS.messages ? sendLocal(conversationId, body) : mutation.mutate(body),
    error: mutation.error,
  };
}

/** Marks a conversation read when the screen opens: POST /conversations/:id/read when live. */
export function useMarkConversationRead(conversationId: string) {
  const markOpened = useChatStore((s) => s.markOpened);
  const queryClient = useQueryClient();
  const { mutate } = useMutation({
    mutationFn: (id: string) => api.post<void>(`${conversationPath(id)}/read`),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['messages'] }),
  });

  useEffect(() => {
    markOpened(conversationId);
    if (!USE_MOCKS.messages) mutate(conversationId);
  }, [conversationId, markOpened, mutate]);
}
