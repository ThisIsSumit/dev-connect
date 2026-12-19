import type { MessageContent } from '@/lib/chat';
import type { Conversation, ID, ISODateString, Message, User } from '@/lib/types';

/** What the query-like hooks here return, whether the data is mocked or live. */
export type LoadState = {
  status: 'pending' | 'error' | 'success';
  error?: unknown;
  retry: () => void;
};

export type Inbox = LoadState & { inbox: readonly Conversation[] };

/** An open conversation. */
export type Chat = {
  id: ID;
  /** Your id as messages have it in `senderId`. */
  myId: ID;
  participant: User;
  /** False until someone has sent the first message, which is what creates it. */
  started: boolean;
  unreadCount: number;
  /** The newest message, read or not. */
  lastMessageId?: ID;
  isTyping: boolean;
  /** When the other person last had it open: they've seen everything up to then. */
  seenAt?: ISODateString;
};

/** `chat` is null when there is no such conversation, undefined while it loads. */
export type ChatState = LoadState & { chat: Chat | null | undefined };

/** Messages oldest first, paged backwards. */
export type Thread = LoadState & {
  messages: readonly Message[];
  hasOlder: boolean;
  loadingOlder: boolean;
  loadOlder: () => void;
};

export type Presence = { online: boolean; lastSeen?: ISODateString };

/** A message being sent. An image comes with its local file and gets its URL once uploaded. */
export type Draft = { content: MessageContent; localUri?: string };

export type Sender = {
  send: (draft: Draft) => void;
  /** Sends a failed message again. */
  retry: (messageId: ID) => void;
  /** Gives up on a failed message. */
  discard: (messageId: ID) => void;
};

/** Reports typing in a conversation. */
export type TypingReporter = {
  /** The text changed. */
  changed: (text: string) => void;
  /** The text was sent, which clears the flag by itself. */
  sent: () => void;
};
