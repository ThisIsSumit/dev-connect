import { readFileSync } from 'node:fs';

import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  doc,
  type Firestore,
  getDoc,
  increment,
  serverTimestamp,
  setLogLevel,
  type WriteBatch,
  writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach } from 'vitest';

import { conversationId, type MessageContent, sendMessage } from '@/lib/chat';

export const ALICE = 'aliceUid';
export const BOB = 'bobUid';
export const EVE = 'eveUid';
export const CHAT = conversationId(ALICE, BOB);

let env: RulesTestEnvironment;

/** Starts each test with an empty database under the real rules. */
export function useRules(): void {
  beforeAll(async () => {
    setLogLevel('silent'); // Refused writes are expected, and the SDK warns about each.
    env = await initializeTestEnvironment({
      projectId: 'demo-devconnect',
      firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
    });
  });
  beforeEach(() => env.clearFirestore());
  afterAll(() => env.cleanup());
}

// rules-unit-testing hands out the older "compat" type; the instance is a normal Firestore.
export const as = (uid: string) =>
  env.authenticatedContext(uid).firestore() as unknown as Firestore;
export const signedOut = () => env.unauthenticatedContext().firestore() as unknown as Firestore;

/** Reads with the rules off, to check what was stored. */
export async function stored(...path: string[]): Promise<Record<string, unknown> | undefined> {
  let data: Record<string, unknown> | undefined;
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore() as unknown as Firestore;
    data = (await getDoc(doc(db, 'conversations', ...path))).data();
  });
  return data;
}

export const text = (value: string): MessageContent => ({ type: 'text', text: value });

/** Sends with the app's own code and returns the message id. */
export async function send(from: string, to: string, content: MessageContent = text('Hi')) {
  const { id, sent } = sendMessage(as(from), { from, to, content });
  await sent;
  return id;
}

type Fields = Record<string, unknown>;
export type Overrides = {
  message?: Fields;
  conversation?: Fields;
  lastMessage?: Fields;
  /** Last chance to add or leave out writes. */
  also?: (batch: WriteBatch, messageId: string) => void;
};

/**
 * The write sendMessage makes, with parts replaced: how an altered app would attack. Without
 * overrides it's accepted (there's a test for that), so a refusal is down to the override.
 */
export function rawSend(db: Firestore, from: string, to: string, overrides: Overrides = {}) {
  const chatId = [from, to].sort().join('_');
  const conversation = doc(db, 'conversations', chatId);
  const message = doc(collection(conversation, 'messages'));
  const batch = writeBatch(db);
  batch.set(message, {
    type: 'text',
    text: 'Hi',
    senderId: from,
    createdAt: serverTimestamp(),
    ...overrides.message,
  });
  batch.set(
    conversation,
    {
      members: [from, to].sort(),
      lastMessage: {
        id: message.id,
        senderId: from,
        type: 'text',
        text: 'Hi',
        ...overrides.lastMessage,
      },
      updatedAt: serverTimestamp(),
      unread: { [from]: 0, [to]: increment(1) },
      readAt: { [from]: serverTimestamp() },
      ...overrides.conversation,
    },
    { merge: true },
  );
  overrides.also?.(batch, message.id);
  return batch.commit();
}
