import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  doc,
  type Firestore,
  increment,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';

import {
  conversationId,
  conversationMembers,
  type LastMessage,
  type MessageContent,
  messageFields,
} from './model';

// The only writes the security rules accept. Sending and editing have to change the message and the
// conversation together, so don't write to these documents anywhere else.

const conversationRef = (db: Firestore, id: string) => doc(db, 'conversations', id);
const messageRef = (db: Firestore, id: string, messageId: string) =>
  doc(db, 'conversations', id, 'messages', messageId);

export const newMessageId = (db: Firestore): string => doc(collection(db, 'conversations')).id;

type Outgoing = {
  from: string;
  to: string;
  content: MessageContent;
  /** From `newMessageId`. Sending the same id twice never makes two messages: the second fails. */
  id?: string;
};

/**
 * Sends a message, starting the conversation if it's their first. Returns the message id at once;
 * `sent` settles when the server has it, which offline is after reconnecting.
 */
export function sendMessage(
  db: Firestore,
  { from, to, content, id = newMessageId(db) }: Outgoing,
): { id: string; sent: Promise<void> } {
  const chatId = conversationId(from, to);
  const fields = messageFields(content);
  const lastMessage: LastMessage = {
    id,
    senderId: from,
    type: fields.type,
    text: fields.text ?? '',
  };

  const batch = writeBatch(db);
  batch.set(messageRef(db, chatId, id), {
    ...fields,
    senderId: from,
    createdAt: serverTimestamp(),
  });
  // A merge, so the same write starts a conversation and continues one.
  batch.set(
    conversationRef(db, chatId),
    {
      members: conversationMembers(from, to),
      lastMessage,
      updatedAt: serverTimestamp(),
      unread: { [from]: 0, [to]: increment(1) },
      readAt: { [from]: serverTimestamp() },
      typing: { [from]: deleteField() },
    },
    { merge: true },
  );
  return { id, sent: batch.commit() };
}

/** Clears your unread count and records when you read. The conversation must exist. */
export function markRead(db: Firestore, chatId: string, uid: string): Promise<void> {
  return updateDoc(conversationRef(db, chatId), {
    [`unread.${uid}`]: 0,
    [`readAt.${uid}`]: serverTimestamp(),
  });
}

/** Says you're typing, or that you stopped. The conversation must exist. */
export function setTyping(
  db: Firestore,
  chatId: string,
  uid: string,
  typing: boolean,
): Promise<void> {
  return updateDoc(conversationRef(db, chatId), {
    [`typing.${uid}`]: typing ? serverTimestamp() : deleteField(),
  });
}

/** Says whether you have the app open, as of now. */
export function setStatus(db: Firestore, uid: string, online: boolean): Promise<void> {
  return setDoc(doc(db, 'status', uid), { online, lastSeen: serverTimestamp() });
}

/** Mutes or unmutes a conversation for you only. */
export function setMuted(
  db: Firestore,
  uid: string,
  chatId: string,
  muted: boolean,
): Promise<void> {
  return setDoc(
    doc(db, 'chatSettings', uid),
    { muted: muted ? arrayUnion(chatId) : arrayRemove(chatId) },
    { merge: true },
  );
}

/**
 * Replaces the content of a message you sent; its type can't change. Needs a connection: whether
 * the inbox preview changes too depends on nothing newer having been sent.
 */
export function editMessage(
  db: Firestore,
  chatId: string,
  messageId: string,
  content: MessageContent,
): Promise<void> {
  const { type, ...fields } = messageFields(content);
  return runTransaction(db, async (tx) => {
    const conversation = await tx.get(conversationRef(db, chatId));
    const message = await tx.get(messageRef(db, chatId, messageId));
    const { senderId, createdAt } = message.data() ?? {};
    // Set rather than update, so a caption or file name that was removed goes away.
    tx.set(message.ref, { ...fields, type, senderId, createdAt });
    if (conversation.get('lastMessage.id') === messageId) {
      tx.update(conversation.ref, { 'lastMessage.text': fields.text ?? '' });
    }
  });
}
