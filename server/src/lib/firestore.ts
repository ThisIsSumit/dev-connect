import { z } from 'zod';

import { env } from './env.js';
import { AppError } from './errors.js';

const TIMEOUT_MS = 5_000;

const messageSchema = z.object({
  fields: z.object({
    senderId: z.object({ stringValue: z.string() }),
    type: z.object({ stringValue: z.enum(['text', 'code', 'repo', 'image']) }),
    text: z.object({ stringValue: z.string() }).optional(),
    createdAt: z.object({ timestampValue: z.string() }),
  }),
});

/** A chat message, without its attachment. */
export interface ChatMessage {
  senderId: string;
  type: 'text' | 'code' | 'repo' | 'image';
  text: string;
  createdAt: Date;
}

const unavailable = (cause?: unknown) =>
  new AppError(503, 'CHAT_UNAVAILABLE', 'Chat is temporarily unavailable', { cause });

/**
 * Reads a message as the person whose ID token this is, so Firestore's rules decide whether they
 * may. The API has no access to chats of its own. Null: no such message, or not theirs to see.
 */
export async function readChatMessage(
  idToken: string,
  conversationId: string,
  messageId: string,
): Promise<ChatMessage | null> {
  const host = env.FIRESTORE_EMULATOR_HOST
    ? `http://${env.FIRESTORE_EMULATOR_HOST}`
    : 'https://firestore.googleapis.com';
  const path = ['conversations', conversationId, 'messages', messageId].map(encodeURIComponent);
  const url = new URL(
    `${host}/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${path.join('/')}`,
  );
  for (const field of ['senderId', 'type', 'text', 'createdAt']) {
    url.searchParams.append('mask.fieldPaths', field);
  }

  let response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw unavailable(err);
  }
  if (response.status === 404 || response.status === 403) return null;
  if (!response.ok) throw unavailable(new Error(`Firestore answered ${response.status}`));
  const result = messageSchema.safeParse(await response.json());
  if (!result.success) return null;
  const { senderId, type, text, createdAt } = result.data.fields;
  return {
    senderId: senderId.stringValue,
    type: type.stringValue,
    text: text?.stringValue ?? '',
    createdAt: new Date(createdAt.timestampValue),
  };
}
