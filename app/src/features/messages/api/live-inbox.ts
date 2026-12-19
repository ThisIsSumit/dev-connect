import { collection, doc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { useEffect } from 'react';
import { create } from 'zustand';

import { showToast } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { type ChatSettingsDoc, setMuted } from '@/lib/chat';
import { getChatDb } from '@/lib/chat/firestore';
import { useAuthStore, useAuthUser } from '@/lib/stores/auth';
import type { Conversation } from '@/lib/types';

import { chatError, type ConversationView, toConversationView } from './convert';
import { usePeople } from './people';
import { useReportPresence } from './presence';
import { saveMutedChats } from './push';
import type { Inbox, LoadState } from './types';

/** Every app start reads this many conversations at most. Older ones open from a profile. */
const INBOX_LIMIT = 100;

type InboxState = {
  status: LoadState['status'];
  error: unknown;
  conversations: readonly ConversationView[];
  muted: readonly string[];
  /** Bumped to listen again after an error, which ends a Firestore listener. */
  attempt: number;
};

const EMPTY: InboxState = {
  status: 'pending',
  error: undefined,
  conversations: [],
  muted: [],
  attempt: 0,
};

/** One listener for the whole app: the inbox, the tab badge and opening chats all read this. */
export const useLiveInboxStore = create<InboxState>()(() => EMPTY);

const listenAgain = () =>
  useLiveInboxStore.setState((s) => ({ status: 'pending', attempt: s.attempt + 1 }));

/** Follows your conversations and reports your presence. Mounted once, while signed in. */
export function useLiveChatSession(): void {
  const uid = useAuthUser()?.uid;
  const attempt = useLiveInboxStore((s) => s.attempt);

  useReportPresence();

  // Another account, or signed out: start from nothing.
  useEffect(() => () => useLiveInboxStore.setState(EMPTY), [uid]);

  useEffect(() => {
    const set = useLiveInboxStore.setState;
    const db = getChatDb();
    if (!uid || !db) {
      set({
        status: 'error',
        error: new ApiError(501, 'CHAT_NOT_CONFIGURED', 'Chat needs Firebase to be set up.'),
      });
      return;
    }
    const stopInbox = onSnapshot(
      query(
        collection(db, 'conversations'),
        where('members', 'array-contains', uid),
        orderBy('updatedAt', 'desc'),
        limit(INBOX_LIMIT),
      ),
      (snapshot) => {
        // An empty answer from this device's memory only means the server can't be reached.
        if (snapshot.empty && snapshot.metadata.fromCache) {
          set({ status: 'error', error: chatError({ code: 'unavailable' }) });
          return;
        }
        set({
          status: 'success',
          error: undefined,
          conversations: snapshot.docs.map((d) =>
            toConversationView(d.id, d.data({ serverTimestamps: 'estimate' }), uid),
          ),
        });
      },
      (error) => set({ status: 'error', error: chatError(error) }),
    );
    const stopSettings = onSnapshot(
      doc(db, 'chatSettings', uid),
      (snapshot) => {
        const settings = snapshot.data() as ChatSettingsDoc | undefined;
        const muted = settings?.muted ?? [];
        set({ muted });
        // Not from this device's memory, which may be older than what the API has.
        if (!snapshot.metadata.fromCache) void saveMutedChats(uid, muted);
      },
      // Without it nothing is muted, which is no reason to hide the inbox.
      (error) => void chatError(error),
    );
    return () => {
      stopInbox();
      stopSettings();
    };
  }, [uid, attempt]);
}

export function useLiveInbox(): Inbox {
  const { status, error, conversations, muted } = useLiveInboxStore();
  const people = usePeople(conversations.map((c) => c.otherUid));

  if (status !== 'success' && conversations.length === 0) {
    return { status, error, retry: listenAgain, inbox: [] };
  }
  if (people.error) {
    return { status: 'error', error: people.error, retry: people.retry, inbox: [] };
  }
  // Someone new's row appears once their name is here.
  const inbox = conversations.flatMap((c): Conversation[] => {
    const participant = people.byUid.get(c.otherUid);
    return participant ? [{ ...c, participant, muted: muted.includes(c.id) }] : [];
  });
  const loading = inbox.length === 0 && conversations.length > 0;
  return { status: loading ? 'pending' : 'success', retry: listenAgain, inbox };
}

export function useLiveUnreadTotal(): number {
  return useLiveInboxStore((s) =>
    s.conversations.reduce((sum, c) => (s.muted.includes(c.id) ? sum : sum + c.unreadCount), 0),
  );
}

/** Shows at once: Firestore applies the write locally, and takes it back if it's refused. */
export function setLiveMuted(conversationId: string, muted: boolean): void {
  const db = getChatDb();
  const uid = useAuthStore.getState().user?.uid;
  if (!db || !uid) return;
  setMuted(db, uid, conversationId, muted).catch((error: unknown) => {
    void chatError(error);
    showToast(muted ? "Couldn't mute this chat" : "Couldn't unmute this chat");
  });
}
