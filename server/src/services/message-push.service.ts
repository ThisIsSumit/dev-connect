import { eq } from 'drizzle-orm';

import { db } from '../db/client.js';
import { users } from '../db/schema/index.js';
import { enqueueMessagePush, type MessagePushJob } from '../jobs/queues.js';
import { badRequest, notFound } from '../lib/errors.js';
import { type ChatMessage, readChatMessage } from '../lib/firestore.js';
import { excerpt } from '../lib/push-content.js';
import { redis } from '../lib/redis.js';
import { sendPush } from './push.service.js';
import { getNotificationSettings, isChatMuted } from './settings.service.js';
import { getUserById } from './users.service.js';

// Messages are in Firestore and are written by the app, so the API doesn't see them. The sender's
// app says when it has sent one.

/** A message is news for this long. A push held up for longer isn't sent. */
const NEWS_MS = 60 * 60 * 1000;

/** The app repeats "this chat is open" every 30 seconds (app: features/messages/api/push.ts). */
export const OPEN_CHAT_SECONDS = 75;

const openChatKey = (conversationId: string, uid: string) => `chat:open:${conversationId}:${uid}`;

/** The other person in a conversation id (both uids, sorted, joined by `_`). 400 if it isn't yours. */
function partnerIn(conversationId: string, uid: string): string {
  const [a = '', b = '', ...rest] = conversationId.split('_');
  const partner = a === uid ? b : b === uid ? a : '';
  if (!partner || !(a < b) || rest.length > 0) {
    throw badRequest("That isn't one of your conversations", 'NOT_YOUR_CONVERSATION');
  }
  return partner;
}

/** Remembers, for a little while, that someone is looking at a chat: it doesn't push to them. */
export async function setChatOpen(
  uid: string,
  conversationId: string,
  open: boolean,
): Promise<void> {
  partnerIn(conversationId, uid);
  const key = openChatKey(conversationId, uid);
  await (open ? redis.set(key, '1', 'EX', OPEN_CHAT_SECONDS) : redis.del(key));
}

const ATTACHMENT = {
  code: 'Sent a code snippet',
  repo: 'Shared a repository',
  image: 'Sent a photo',
} as const;

const previewOf = ({ type, text }: ChatMessage) =>
  excerpt(text) || (type === 'text' ? 'Sent a message' : ATTACHMENT[type]);

/**
 * Queues the push for a message its sender just sent. Their own token reads it from Firestore, so
 * nobody can push words they didn't send. 404 MESSAGE_NOT_FOUND.
 */
export async function announceMessage(
  sender: { uid: string; id: string; idToken: string },
  conversationId: string,
  messageId: string,
): Promise<void> {
  const recipientUid = partnerIn(conversationId, sender.uid);
  const message = await readChatMessage(sender.idToken, conversationId, messageId);
  if (message?.senderId !== sender.uid) {
    throw notFound('That message was not found', 'MESSAGE_NOT_FOUND');
  }
  const [recipient] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.firebaseUid, recipientUid));
  if (!recipient) return;
  await enqueueMessagePush({
    type: 'message',
    messageId,
    conversationId,
    senderId: sender.id,
    recipientId: recipient.id,
    recipientUid,
    preview: previewOf(message),
    sentAt: message.createdAt.getTime(),
  });
}

/** Pushes a chat message, unless they turned messages off, muted the chat or have it open. */
export async function sendMessagePush(job: MessagePushJob): Promise<void> {
  if (Date.now() - job.sentAt > NEWS_MS) return;
  const { conversationId, recipientId } = job;
  if (await redis.exists(openChatKey(conversationId, job.recipientUid))) return;
  const settings = await getNotificationSettings(recipientId);
  if (!settings.messages || (await isChatMuted(recipientId, conversationId))) return;
  const sender = await getUserById(job.senderId);
  if (!sender) return;
  await sendPush(recipientId, `message:${job.messageId}`, {
    title: sender.name,
    body: job.preview,
    url: `/chat/${conversationId}`,
    channel: 'messages',
    tag: conversationId,
    conversationId,
  });
}
