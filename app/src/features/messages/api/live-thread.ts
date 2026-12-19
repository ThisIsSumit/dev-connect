import {
  collection,
  doc,
  type DocumentSnapshot,
  getDocsFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
} from 'firebase/firestore';
import { useEffect, useRef, useState } from 'react';

import { showToast } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { conversationId, markRead } from '@/lib/chat';
import { getChatDb } from '@/lib/chat/firestore';
import { useAuthUser } from '@/lib/stores/auth';
import { type OutboxItem, useOutbox } from '@/lib/stores/outbox';
import type { Message } from '@/lib/types';

import {
  chatError,
  contentFields,
  type ConversationView,
  toConversationView,
  toMessage,
} from './convert';
import { useLiveInboxStore } from './live-inbox';
import { usePeople } from './people';
import { applyOlder, applyWindow, EMPTY_THREAD, oldest, type ThreadState } from './thread-state';
import type { Chat, ChatState, Thread } from './types';
import { useIsTyping } from './typing';

const THREAD_PAGE = 30;

/** The other person in a conversation id, or null if the id isn't one of yours. */
function partnerIn(id: string, myUid: string | undefined): string | null {
  const other = id.split('_').find((uid) => uid !== myUid);
  if (!myUid || !other) return null;
  try {
    return conversationId(myUid, other) === id ? other : null;
  } catch {
    return null;
  }
}

/** `view` is null when the conversation hasn't started. */
type DocState = { id: string; view: ConversationView | null; error?: unknown };

export function useLiveChat(id: string): ChatState {
  const myUid = useAuthUser()?.uid;
  const partner = partnerIn(id, myUid);
  const people = usePeople(partner ? [partner] : []);
  // Coming from the inbox it's already known, so the chat opens without a spinner.
  const fromInbox = useLiveInboxStore((s) => s.conversations.find((c) => c.id === id));
  const [state, setState] = useState<DocState>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const db = getChatDb();
    if (!db || !myUid || !partner) return;
    return onSnapshot(
      doc(db, 'conversations', id),
      (snapshot) => {
        const data = snapshot.data({ serverTimestamps: 'estimate' });
        // "Not there" from this device's memory only means the server can't be reached.
        const error =
          !data && snapshot.metadata.fromCache ? chatError({ code: 'unavailable' }) : undefined;
        setState({ id, view: data ? toConversationView(id, data, myUid) : null, error });
      },
      (error) => setState({ id, view: null, error: chatError(error) }),
    );
  }, [id, myUid, partner, attempt]);

  const current = state?.id === id ? state : undefined;
  const view = current ? current.view : fromInbox;
  const isTyping = useIsTyping(view?.typingAt);

  const retry = () => {
    people.retry();
    setState(undefined);
    setAttempt((n) => n + 1);
  };
  if (!partner || !myUid) return { status: 'success', chat: null, retry };
  const error = current?.error ?? people.error;
  if (error) return { status: 'error', error, chat: undefined, retry };
  const participant = people.byUid.get(partner);
  if (!participant || view === undefined) return { status: 'pending', chat: undefined, retry };
  // A link to a chat with someone who doesn't exist. With messages in it, it still opens.
  if (!view && !participant.handle) return { status: 'success', chat: null, retry };
  return {
    status: 'success',
    retry,
    chat: {
      id,
      myId: myUid,
      participant,
      started: view !== null,
      unreadCount: view?.unreadCount ?? 0,
      lastMessageId: view?.lastMessage.id,
      isTyping,
      seenAt: view?.seenAt,
    },
  };
}

type Stored = { message: Message; snapshot: DocumentSnapshot };

const NO_ITEMS: readonly OutboxItem[] = [];

/** Puts messages the server doesn't have yet among the ones it does. */
function withOutbox(stored: readonly Message[], items: readonly OutboxItem[]): Message[] {
  const messages = [...stored];
  const known = new Set(stored.map((m) => m.id));
  for (const item of items) {
    if (known.has(item.id)) continue;
    const message: Message = {
      id: item.id,
      conversationId: item.conversationId,
      senderId: item.from,
      ...contentFields(item.content, item.localUri),
      sentAt: item.createdAt,
      delivery: item.status,
    };
    // One being sent is the newest. One that failed stays where it was written.
    let at = messages.length;
    if (item.status === 'failed') {
      while (at > 0 && (messages[at - 1]?.sentAt ?? '') > item.createdAt) at--;
    }
    messages.splice(at, 0, message);
  }
  return messages;
}

/** The newest 30 messages live, older ones 30 at a time, and this device's unsent ones. */
export function useLiveThread(id: string): Thread {
  const [state, setState] = useState<ThreadState<Stored>>(EMPTY_THREAD);
  const [error, setError] = useState<unknown>();
  const [loaded, setLoaded] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const busy = useRef(false);

  useEffect(() => {
    const db = getChatDb();
    if (!db) return;
    return onSnapshot(
      query(
        collection(db, 'conversations', id, 'messages'),
        orderBy('createdAt', 'desc'),
        limit(THREAD_PAGE),
      ),
      // Also when only the metadata changes: that's how a sent message stops being pending.
      { includeMetadataChanges: true },
      (snapshot) => {
        const { fromCache } = snapshot.metadata;
        if (fromCache && snapshot.empty) {
          setError(chatError({ code: 'unavailable' }));
          return;
        }
        const { localImages } = useOutbox.getState();
        const entries = snapshot.docs.map((d) => {
          const data = d.data({ serverTimestamps: 'estimate' });
          const message = toMessage(id, d.id, data, localImages[d.id]);
          const pending = d.metadata.hasPendingWrites;
          return {
            id: d.id,
            pending,
            value: {
              message: pending ? { ...message, delivery: 'sending' as const } : message,
              snapshot: d,
            },
          };
        });
        setError(undefined);
        setLoaded(true);
        setState((s) => applyWindow(s, entries, { fromCache, pageSize: THREAD_PAGE }));
      },
      (e) => setError(chatError(e)),
    );
  }, [id, attempt]);

  const loadOlder = () => {
    const db = getChatDb();
    const last = oldest(state);
    if (!db || !last || !state.hasOlder || busy.current) return;
    busy.current = true;
    setLoadingOlder(true);
    // From the server only: this device's memory could end early and look like the start.
    getDocsFromServer(
      query(
        collection(db, 'conversations', id, 'messages'),
        orderBy('createdAt', 'desc'),
        startAfter(last.value.snapshot),
        limit(THREAD_PAGE),
      ),
    )
      .then(
        ({ docs }) => {
          const page = docs.map((d) => ({
            id: d.id,
            pending: false,
            value: { message: toMessage(id, d.id, d.data()), snapshot: d },
          }));
          setState((s) => applyOlder(s, page, { after: last.id, pageSize: THREAD_PAGE }));
        },
        (e: unknown) => showToast(errorMessage(chatError(e))),
      )
      .finally(() => {
        busy.current = false;
        setLoadingOlder(false);
      });
  };

  const items = useOutbox((s) => s.items);
  const mine = items.some((i) => i.conversationId === id)
    ? items.filter((i) => i.conversationId === id)
    : NO_ITEMS;
  const entries = [...state.window, ...state.older];

  // A message can arrive without this device hearing back (the app was closed): then it was sent.
  const arrived = mine
    .filter((i) => i.status === 'failed' && entries.some((e) => e.id === i.id && !e.pending))
    .map((i) => i.id)
    .join();
  useEffect(() => {
    if (arrived) useOutbox.getState().remove(...arrived.split(','));
  }, [arrived]);

  const messages = withOutbox(entries.map((e) => e.value.message).reverse(), mine);
  return {
    status: loaded || messages.length > 0 ? 'success' : error ? 'error' : 'pending',
    error,
    retry: () => {
      setError(undefined);
      setAttempt((n) => n + 1);
    },
    messages,
    hasOlder: state.hasOlder,
    loadingOlder,
    loadOlder,
  };
}

/** Marks the chat read while it's on screen and there's something unread. */
export function useLiveMarkRead(
  { id, myId, lastMessageId, unreadCount }: Chat,
  visible: boolean,
): void {
  const unread = visible && unreadCount > 0;
  // Firestore takes a refused write back, which would make it unread and start this over.
  const refused = useRef<string>(undefined);

  useEffect(() => {
    const db = getChatDb();
    if (!unread || !db || (lastMessageId && refused.current === lastMessageId)) return;
    markRead(db, id, myId).catch((error: unknown) => {
      refused.current = lastMessageId;
      void chatError(error);
    });
  }, [unread, id, myId, lastMessageId]);
}
