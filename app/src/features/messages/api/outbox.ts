import { doc, getDocFromServer } from 'firebase/firestore';

import { showToast } from '@/components/ui';
import { type MessageContent, newMessageId, sendMessage } from '@/lib/chat';
import { getChatDb } from '@/lib/chat/firestore';
import { deletePostImage, uploadPostImage } from '@/lib/storage';
import { type OutboxItem, useOutbox } from '@/lib/stores/outbox';

import { chatError } from './convert';
import { announceSent } from './push';
import { type RepoLookup, withRepoCard } from './repo-link';
import type { Draft } from './types';

const find = (id: string) => useOutbox.getState().items.find((i) => i.id === id);

/** Uploads the image or looks the repository up, so the message is ready to store. */
async function prepare(item: OutboxItem, lookup: RepoLookup): Promise<MessageContent> {
  const { update } = useOutbox.getState();
  const { content } = item;
  if (content.type === 'image' && !content.imageUrl) {
    if (!item.localUri) throw new Error('The image is gone');
    const { url, path } = await uploadPostImage(item.localUri, () => undefined).done;
    const uploaded = { ...content, imageUrl: url };
    update(item.id, { content: uploaded, uploadPath: path });
    return uploaded;
  }
  if (content.type === 'text') {
    const card = await withRepoCard(content, lookup);
    if (card !== content) update(item.id, { content: card });
    return card;
  }
  return content;
}

/**
 * Takes a message from the outbox to Firestore. Offline, Firestore keeps the write and sends it
 * when it's back, so it stays "sending"; anything else that goes wrong makes it "failed".
 */
async function deliver(item: OutboxItem, lookup: RepoLookup): Promise<void> {
  const { update, remove } = useOutbox.getState();
  try {
    const db = getChatDb();
    if (!db) throw new Error('Firebase is not set up');
    const content = await prepare(item, lookup);
    // Signed out, or another account signed in, during the upload.
    if (!find(item.id)) return;
    await sendMessage(db, { from: item.from, to: item.to, content, id: item.id }).sent;
    remove(item.id);
    void announceSent(item.conversationId, item.id);
  } catch (error) {
    void chatError(error);
    if (!find(item.id)) return;
    update(item.id, { status: 'failed' });
    showToast('Message not sent');
  }
}

export function sendFromOutbox(
  { from, to, conversationId }: Pick<OutboxItem, 'from' | 'to' | 'conversationId'>,
  { content, localUri }: Draft,
  lookup: RepoLookup,
): void {
  const db = getChatDb();
  if (!db) return;
  const item: OutboxItem = {
    id: newMessageId(db),
    conversationId,
    from,
    to,
    content,
    localUri,
    createdAt: new Date().toISOString(),
    status: 'sending',
  };
  useOutbox.getState().add(item);
  void deliver(item, lookup);
}

async function hasArrived({ conversationId, id }: OutboxItem): Promise<boolean> {
  const db = getChatDb();
  if (!db) return false;
  const ref = doc(db, 'conversations', conversationId, 'messages', id);
  return (await getDocFromServer(ref)).exists();
}

/** Sends a failed message again, unless it did arrive after all. */
export async function retryFromOutbox(id: string, lookup: RepoLookup): Promise<void> {
  const item = find(id);
  if (item?.status !== 'failed') return;
  const { update, remove } = useOutbox.getState();
  update(id, { status: 'sending' });
  try {
    if (await hasArrived(item)) {
      remove(id);
      void announceSent(item.conversationId, id);
      return;
    }
  } catch {
    update(id, { status: 'failed' });
    showToast('Message not sent');
    return;
  }
  await deliver(item, lookup);
}

/** Gives up on a failed message, and its uploaded image. */
export function discardFromOutbox(id: string): void {
  const item = find(id);
  if (item?.status !== 'failed') return;
  useOutbox.getState().remove(id);
  const { uploadPath } = item;
  if (!uploadPath) return;
  // Only when the message really isn't there: it would lose its image.
  hasArrived(item).then(
    (arrived) => {
      if (!arrived) void deletePostImage(uploadPath);
    },
    () => undefined,
  );
}
