import type { Timestamp } from 'firebase/firestore';

import type { MessagePreview, Repo } from '@/lib/types';

// What chat looks like in Firestore. `firebase/firestore.rules` enforces all of this, limits
// included, and its tests use this file: change both together.

/** conversations/{id}, where the id is `conversationId(uidA, uidB)`. Keyed by Firebase uid throughout. */
export type ConversationDoc = {
  /** Both uids, sorted. Never changes. */
  members: readonly [string, string];
  /** The newest message, for the inbox. */
  lastMessage: LastMessage;
  /** When lastMessage was sent. */
  updatedAt: Timestamp;
  /** Messages each member hasn't read. */
  unread: Readonly<Record<string, number>>;
  /** When each member last had the chat open. Missing until their first time. */
  readAt: Readonly<Record<string, Timestamp>>;
  /** When each member last reported typing. Gone once they stop, or send. */
  typing?: Readonly<Record<string, Timestamp>>;
};

export type LastMessage = MessagePreview;

/** status/{uid}: whether someone has the app open. Any signed-in person can look it up. */
export type StatusDoc = {
  online: boolean;
  /** Refreshed while online, so a stale one means the app was killed. */
  lastSeen: Timestamp;
};

/** chatSettings/{uid}: only its owner can read it, so nobody can tell they were muted. */
export type ChatSettingsDoc = {
  /** Ids of muted conversations. */
  muted: readonly string[];
};

/** A repository card. `pinned` only means something on a profile. */
export type ChatRepo = Omit<Repo, 'pinned'>;

/** What a message says. Everything but plain text can have a caption in `text`. */
export type MessageContent =
  | { type: 'text'; text: string }
  | { type: 'code'; code: string; lang: string; filename?: string; text?: string }
  | { type: 'repo'; repo: ChatRepo; text?: string }
  | {
      type: 'image';
      imageUrl: string;
      /** Width over height, so the list can leave room before it loads. */
      aspectRatio?: number;
      text?: string;
    };

/** conversations/{id}/messages/{id}. */
export type MessageDoc = MessageContent & { senderId: string; createdAt: Timestamp };

export const CHAT_LIMITS = {
  text: 2_000,
  code: 5_000,
  lang: 30,
  filename: 80,
  imageUrl: 2_048,
  aspectRatio: { min: 0.2, max: 5 },
  muted: 500,
} as const;

/** Firebase uids are letters and digits, so `_` can't appear in one. */
const UID = /^[A-Za-z0-9]{1,128}$/;

/** Both uids, sorted the same way on every device (by code unit, as the rules compare them). */
export function conversationMembers(uidA: string, uidB: string): readonly [string, string] {
  if (!UID.test(uidA) || !UID.test(uidB)) throw new Error('Not a Firebase uid');
  if (uidA === uidB) throw new Error("You can't start a chat with yourself");
  return uidA < uidB ? [uidA, uidB] : [uidB, uidA];
}

/** The one conversation two people can have, whoever starts it. */
export const conversationId = (uidA: string, uidB: string): string =>
  conversationMembers(uidA, uidB).join('_');

/**
 * Only the fields a message of this type stores: text trimmed, and empty or missing ones left out
 * (Firestore refuses `undefined`).
 */
export function messageFields(content: MessageContent): MessageContent {
  const text = content.text?.trim();
  const caption = text ? { text } : {};
  switch (content.type) {
    case 'text':
      return { type: 'text', text: text ?? '' };
    case 'code': {
      const { code, lang, filename } = content;
      return { type: 'code', code, lang, ...(filename ? { filename } : {}), ...caption };
    }
    case 'repo': {
      const { owner, name, stars, description, language, license } = content.repo;
      const repo: ChatRepo = {
        owner,
        name,
        stars,
        ...(description ? { description } : {}),
        ...(language ? { language } : {}),
        ...(license ? { license } : {}),
      };
      return { type: 'repo', repo, ...caption };
    }
    case 'image': {
      const { min, max } = CHAT_LIMITS.aspectRatio;
      const { imageUrl, aspectRatio } = content;
      const ratio = aspectRatio
        ? { aspectRatio: Math.min(max, Math.max(min, aspectRatio)) }
        : undefined;
      return { type: 'image', imageUrl, ...ratio, ...caption };
    }
  }
}
