import { Timestamp, type DocumentData } from 'firebase/firestore';

import { ApiError } from '@/lib/api';
import type { ConversationDoc, MessageContent, MessageDoc } from '@/lib/chat';
import type { Message, MessagePreview, User } from '@/lib/types';

/** Firestore's error as one the screens know how to show. */
export function chatError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  const code = (error as { code?: unknown } | null)?.code;
  if (__DEV__) console.warn('Firestore refused or failed', code ?? error);
  return code === 'unavailable'
    ? new ApiError(0, 'CHAT_OFFLINE', 'Chat is unreachable', { cause: error })
    : new ApiError(502, 'CHAT_FAILED', "Messages couldn't load. Please try again.", {
        cause: error,
      });
}

/** What every message has in common, as the app's `Message`. */
export function contentFields(
  content: MessageContent,
  localUri?: string,
): Pick<Message, 'body' | 'code' | 'repo' | 'image'> {
  const body = content.text ?? '';
  switch (content.type) {
    case 'text':
      return { body };
    case 'code':
      return {
        body,
        code: { code: content.code, language: content.lang, filename: content.filename },
      };
    case 'repo':
      return { body, repo: content.repo };
    case 'image':
      return {
        body,
        image: { uri: localUri ?? content.imageUrl, aspectRatio: content.aspectRatio },
      };
  }
}

export function toMessage(
  conversationId: string,
  id: string,
  data: DocumentData,
  localUri?: string,
): Message {
  const message = data as MessageDoc;
  return {
    id,
    conversationId,
    senderId: message.senderId,
    ...contentFields(message, localUri),
    sentAt: message.createdAt.toDate().toISOString(),
  };
}

/** A conversation document, seen by one of its members. */
export type ConversationView = {
  id: string;
  otherUid: string;
  lastMessage: MessagePreview;
  updatedAt: string;
  unreadCount: number;
  /** When they last reported typing, in ms. */
  typingAt?: number;
  /** When they last had the chat open. */
  seenAt?: string;
};

export function toConversationView(
  id: string,
  data: DocumentData,
  myUid: string,
): ConversationView {
  const { members, lastMessage, updatedAt, unread, readAt, typing } = data as ConversationDoc;
  const otherUid = members[0] === myUid ? members[1] : members[0];
  const seen = readAt[otherUid];
  const typingAt = typing?.[otherUid];
  return {
    id,
    otherUid,
    lastMessage,
    updatedAt: updatedAt.toDate().toISOString(),
    unreadCount: unread[myUid] ?? 0,
    typingAt: typingAt instanceof Timestamp ? typingAt.toMillis() : undefined,
    seenAt: seen instanceof Timestamp ? seen.toDate().toISOString() : undefined,
  };
}

/** Stands in for someone whose profile is gone, or couldn't be loaded. No handle: no profile. */
export const placeholderUser = (uid: string, name: string): User => ({
  id: uid,
  uid,
  name,
  handle: '',
  headline: '',
  skills: [],
  stats: { followers: 0, following: 0, posts: 0 },
  joinedAt: new Date(0).toISOString(),
});
