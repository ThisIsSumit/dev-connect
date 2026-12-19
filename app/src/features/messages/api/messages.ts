import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { USE_MOCKS } from '@/lib/api';
import { conversationId } from '@/lib/chat';
import { useAuthUser } from '@/lib/stores/auth';
import { useMockChatStore } from '@/lib/stores/chat';
import { useOutbox } from '@/lib/stores/outbox';
import type { User } from '@/lib/types';

import { useRepoLookup } from '../../post/api/posts';
import { setLiveMuted, useLiveInbox, useLiveUnreadTotal } from './live-inbox';
import { useLiveChat, useLiveMarkRead, useLiveThread } from './live-thread';
import {
  mockChatIdWith,
  sendMock,
  useMockChat,
  useMockInbox,
  useMockMarkRead,
  useMockThread,
  useMockUnreadTotal,
} from './mock';
import { discardFromOutbox, retryFromOutbox, sendFromOutbox } from './outbox';
import { useLivePresence } from './presence';
import { useReportOpenChat } from './push';
import { findRepoLink } from './repo-link';
import { createTypingReporter } from './typing';
import type { Chat, Presence, Sender, TypingReporter } from './types';

// Messages come from Firestore, with listeners instead of API queries. The flag is fixed for as
// long as the app runs, so a hook picked by it is always the same one.
const mocked = USE_MOCKS.messages;

/** Your conversations, most recently active first. */
export const useInbox = mocked ? useMockInbox : useLiveInbox;

/** For the Messages tab badge. Muted conversations don't count. */
export const useTotalUnreadMessages = mocked ? useMockUnreadTotal : useLiveUnreadTotal;

/** One conversation, also before its first message. */
export const useChat = mocked ? useMockChat : useLiveChat;

export const useThread = mocked ? useMockThread : useLiveThread;

export const setConversationMuted: (id: string, muted: boolean) => void = mocked
  ? (id, muted) => useMockChatStore.getState().setMuted(id, muted)
  : setLiveMuted;

/** Whether someone is online, and when they last were. */
export function usePresence(user: User): Presence {
  const live = useLivePresence(mocked ? undefined : user.uid);
  return mocked ? { online: Boolean(user.online) } : live;
}

/**
 * The id of your conversation with someone, whether or not it has started: /chat/[id] opens either
 * way. Null when you can't write to them (yourself, or their profile hasn't loaded yet).
 */
export function useChatIdWith(user: User): string | null {
  const myUid = useAuthUser()?.uid;
  if (mocked) return mockChatIdWith(user);
  if (!myUid || !user.uid) return null;
  try {
    return conversationId(myUid, user.uid);
  } catch {
    return null; // Yourself, or an account chat can't address.
  }
}

/** Sends, retries and discards messages in a conversation. They show up in `useThread` at once. */
export function useSender(chat: Chat): Sender {
  const lookup = useRepoLookup();
  return {
    send: (draft) => {
      if (mocked) {
        sendMock(chat, draft, lookup);
        return;
      }
      const to = chat.participant.uid;
      if (to) sendFromOutbox({ from: chat.myId, to, conversationId: chat.id }, draft, lookup);
    },
    retry: (id) => void retryFromOutbox(id, lookup),
    discard: discardFromOutbox,
  };
}

const PRELOAD_AFTER_MS = 400;

/** Looks up a repository link while it's still in the text field, so its card is ready to send. */
export function useRepoPreload(text: string): void {
  const lookup = useRepoLookup();
  const { owner, name } = findRepoLink(text) ?? {};
  useEffect(() => {
    if (!owner || !name) return;
    // Wait for a name being typed to be finished.
    const timer = setTimeout(() => {
      lookup(owner, name).catch(() => undefined);
    }, PRELOAD_AFTER_MS);
    return () => clearTimeout(timer);
  }, [owner, name, lookup]);
}

/** Tells the other person you're typing, once the conversation exists. Stops when you leave. */
export function useTypingReporter({ id, myId, started }: Chat): TypingReporter {
  const reporter = useRef<TypingReporter>(null);
  useEffect(() => {
    if (mocked || !started) return;
    const created = createTypingReporter(id, myId);
    reporter.current = created;
    return () => {
      created.stop();
      reporter.current = null;
    };
  }, [id, myId, started]);
  return {
    changed: (text) => reporter.current?.changed(text),
    sent: () => reporter.current?.sent(),
  };
}

/** Whether the app is in the foreground with this screen in front. */
function useIsVisible(): boolean {
  const focused = useIsFocused();
  const [active, setActive] = useState(() => AppState.currentState !== 'background');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) =>
      setActive(state === 'active'),
    );
    return () => subscription.remove();
  }, []);
  return focused && active;
}

const useMarkReadWhile = mocked ? useMockMarkRead : useLiveMarkRead;

/** Marks the conversation read, and keeps it from pushing to you, for as long as it's on screen. */
export function useMarkRead(chat: Chat): void {
  const visible = useIsVisible();
  useMarkReadWhile(chat, visible);
  useReportOpenChat(chat.id, visible);
}

/** Whether a message you wrote here is waiting to be sent again, for the inbox. */
export function useHasUnsent(id: string): boolean {
  return useOutbox((s) => s.items.some((i) => i.conversationId === id && i.status === 'failed'));
}
