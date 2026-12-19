import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { describe, expect, it } from 'vitest';

import { markRead, setTyping } from '@/lib/chat';

import {
  ALICE,
  as,
  BOB,
  CHAT,
  EVE,
  rawSend,
  send,
  signedOut,
  stored,
  text,
  useRules,
} from './helpers';

useRules();

const chat = (uid: string) => doc(as(uid), 'conversations', CHAT);
const past = Timestamp.fromMillis(Date.now() - 60_000);

describe('reading conversations', () => {
  it('lets both members in, and nobody else', async () => {
    await send(ALICE, BOB);
    await assertSucceeds(getDoc(chat(ALICE)));
    await assertSucceeds(getDoc(chat(BOB)));
    await assertFails(getDoc(chat(EVE)));
    await assertFails(getDoc(doc(signedOut(), 'conversations', CHAT)));
  });

  it('lets only the pair look for a chat that does not exist yet', async () => {
    expect((await assertSucceeds(getDoc(chat(BOB)))).exists()).toBe(false);
    await assertFails(getDoc(chat(EVE)));
  });

  it('lists your own inbox, newest first, and never all of them', async () => {
    await send(ALICE, BOB);
    await send(EVE, ALICE);
    await send(EVE, BOB);
    const inbox = (uid: string, whose = uid) =>
      query(
        collection(as(uid), 'conversations'),
        where('members', 'array-contains', whose),
        orderBy('updatedAt', 'desc'),
      );
    const mine = await assertSucceeds(getDocs(inbox(ALICE)));
    expect(mine.docs.map((d) => d.id)).toEqual([`${ALICE}_${EVE}`, CHAT]);
    await assertFails(getDocs(inbox(EVE, ALICE)));
    await assertFails(getDocs(collection(as(ALICE), 'conversations')));
    await assertFails(getDocs(collection(signedOut(), 'conversations')));
  });
});

describe('starting a conversation', () => {
  it('works for either member and stores the model', async () => {
    const id = await send(BOB, ALICE, text('Hello'));
    expect(await stored(CHAT)).toEqual({
      members: [ALICE, BOB],
      lastMessage: { id, senderId: BOB, type: 'text', text: 'Hello' },
      updatedAt: expect.any(Timestamp),
      unread: { [ALICE]: 1, [BOB]: 0 },
      readAt: { [BOB]: expect.any(Timestamp) },
    });
  });

  it('keeps one thread and every message when both start at once', async () => {
    await Promise.all([
      send(ALICE, BOB),
      send(BOB, ALICE),
      send(ALICE, BOB),
      send(BOB, ALICE),
      send(ALICE, BOB),
    ]);
    const thread = await getDocs(collection(as(ALICE), 'conversations', CHAT, 'messages'));
    expect(thread.size).toBe(5);
  });

  it('accepts the raw write the tests below change', () =>
    assertSucceeds(rawSend(as(ALICE), ALICE, BOB)));

  it('refuses outsiders and signed-out writers', async () => {
    await assertFails(rawSend(as(EVE), ALICE, BOB));
    await assertFails(rawSend(signedOut(), ALICE, BOB));
  });

  it('refuses a conversation with yourself', () => assertFails(rawSend(as(ALICE), ALICE, ALICE)));

  it('refuses a second thread for the same pair', async () => {
    const data = {
      members: [BOB, ALICE],
      lastMessage: { id: 'm', senderId: ALICE, type: 'text', text: 'Hi' },
      updatedAt: serverTimestamp(),
      unread: { [ALICE]: 0, [BOB]: 1 },
      readAt: { [ALICE]: serverTimestamp() },
    };
    for (const id of [`${BOB}_${ALICE}`, `${CHAT}_2`, 'another', ALICE])
      for (const members of [
        [ALICE, BOB],
        [BOB, ALICE],
      ]) {
        const db = as(ALICE);
        const batch = writeBatch(db);
        batch.set(doc(db, 'conversations', id), { ...data, members });
        batch.set(doc(db, 'conversations', id, 'messages', 'm'), {
          type: 'text',
          text: 'Hi',
          senderId: ALICE,
          createdAt: serverTimestamp(),
        });
        await assertFails(batch.commit());
      }
  });

  it.each([
    ['members out of order', { members: [BOB, ALICE] }],
    ['a third member', { members: [ALICE, BOB, EVE] }],
    ['someone else as the member', { members: [ALICE, EVE] }],
    ['a uid with the separator in it', { members: [ALICE, 'bob_eve'] }],
    ['an extra field', { title: 'Ours' }],
    ['a made-up time', { updatedAt: past }],
    ['my own message as unread', { unread: { [ALICE]: 1, [BOB]: 1 } }],
    ['several unread at once', { unread: { [ALICE]: 0, [BOB]: 99 } }],
    ['an unread count for an outsider', { unread: { [ALICE]: 0, [BOB]: 1, [EVE]: 1 } }],
    ['a read time for the other member', { readAt: { [ALICE]: serverTimestamp(), [BOB]: past } }],
    ['a read time for an outsider', { readAt: { [ALICE]: serverTimestamp(), [EVE]: past } }],
    ['typing as the other member', { typing: { [BOB]: serverTimestamp() } }],
    ['typing as an outsider', { typing: { [EVE]: serverTimestamp() } }],
    ['typing at a made-up time', { typing: { [ALICE]: past } }],
  ])('refuses %s, at the start and later on', async (_name, conversation) => {
    await assertFails(rawSend(as(ALICE), ALICE, BOB, { conversation }));
    await send(ALICE, BOB);
    await markRead(as(BOB), CHAT, BOB);
    await assertFails(rawSend(as(ALICE), ALICE, BOB, { conversation }));
  });

  // Otherwise "eveUid" would pass for a member of "aliceUid_bob_eveUid".
  it('refuses uids with the separator in them', async () => {
    await assertFails(rawSend(as(ALICE), ALICE, `zed_${EVE}`));
    await assertFails(rawSend(as(BOB), BOB, `a_${EVE}`));
  });

  it('refuses a conversation without its message', () =>
    assertFails(
      setDoc(chat(ALICE), {
        members: [ALICE, BOB],
        lastMessage: { id: 'none', senderId: ALICE, type: 'text', text: 'Hi' },
        updatedAt: serverTimestamp(),
        unread: { [ALICE]: 0, [BOB]: 1 },
        readAt: { [ALICE]: serverTimestamp() },
      }),
    ));
});

describe('changing a conversation', () => {
  it('counts unread messages for the other member only', async () => {
    await send(ALICE, BOB);
    await send(ALICE, BOB);
    expect((await stored(CHAT))?.['unread']).toEqual({ [ALICE]: 0, [BOB]: 2 });
    await send(BOB, ALICE);
    expect((await stored(CHAT))?.['unread']).toEqual({ [ALICE]: 1, [BOB]: 0 });
  });

  it('lets you mark it read', async () => {
    await send(ALICE, BOB);
    await assertSucceeds(markRead(as(BOB), CHAT, BOB));
    const after = await stored(CHAT);
    expect(after?.['unread']).toEqual({ [ALICE]: 0, [BOB]: 0 });
    expect(after?.['readAt']).toEqual({
      [ALICE]: expect.any(Timestamp),
      [BOB]: expect.any(Timestamp),
    });
  });

  it('refuses marking it read for someone else', async () => {
    await send(ALICE, BOB);
    await assertFails(markRead(as(ALICE), CHAT, BOB));
    await assertFails(markRead(as(EVE), CHAT, EVE));
    await assertFails(markRead(as(EVE), CHAT, BOB));
    await assertFails(markRead(signedOut(), CHAT, BOB));
  });

  it.each([
    ['new members', { members: [ALICE, EVE] }],
    ['an extra field', { title: 'Ours' }],
    ['a new time alone', { updatedAt: serverTimestamp() }],
    ['a made-up preview', { 'lastMessage.text': 'I owe Bob money' }],
    ['a preview from someone else', { 'lastMessage.senderId': BOB }],
    ['their unread count', { [`unread.${BOB}`]: 0, [`readAt.${ALICE}`]: serverTimestamp() }],
    [
      'an unread count for an outsider',
      { [`unread.${EVE}`]: 1, [`readAt.${ALICE}`]: serverTimestamp() },
    ],
    [
      'a new preview while reading',
      { 'lastMessage.text': 'Hi!', [`readAt.${ALICE}`]: serverTimestamp() },
    ],
    [
      'my unread count set above 0',
      { [`unread.${ALICE}`]: 5, [`readAt.${ALICE}`]: serverTimestamp() },
    ],
    ['a made-up read time', { [`unread.${ALICE}`]: 0, [`readAt.${ALICE}`]: past }],
    ['a removed field', { readAt: deleteField() }],
  ])('refuses %s', async (_name, change) => {
    await send(ALICE, BOB);
    await assertFails(updateDoc(chat(ALICE), change));
  });

  it('refuses pointing the preview back at an older message', async () => {
    const first = await send(ALICE, BOB, text('First'));
    await send(ALICE, BOB, text('Second'));
    await assertFails(
      updateDoc(chat(ALICE), {
        lastMessage: { id: first, senderId: ALICE, type: 'text', text: 'First' },
      }),
    );
  });

  it('lets you say you are typing, and stop', async () => {
    await send(ALICE, BOB);
    await assertSucceeds(setTyping(as(BOB), CHAT, BOB, true));
    await assertSucceeds(setTyping(as(ALICE), CHAT, ALICE, true));
    expect((await stored(CHAT))?.['typing']).toEqual({
      [ALICE]: expect.any(Timestamp),
      [BOB]: expect.any(Timestamp),
    });
    await assertSucceeds(setTyping(as(BOB), CHAT, BOB, false));
    expect((await stored(CHAT))?.['typing']).toEqual({ [ALICE]: expect.any(Timestamp) });
  });

  it('stops your typing when you send, and leaves theirs', async () => {
    await send(ALICE, BOB);
    await setTyping(as(ALICE), CHAT, ALICE, true);
    await setTyping(as(BOB), CHAT, BOB, true);
    await send(ALICE, BOB);
    expect((await stored(CHAT))?.['typing']).toEqual({ [BOB]: expect.any(Timestamp) });
  });

  it('refuses typing for someone else', async () => {
    await send(ALICE, BOB);
    await setTyping(as(BOB), CHAT, BOB, true);
    await assertFails(setTyping(as(ALICE), CHAT, BOB, true));
    await assertFails(setTyping(as(ALICE), CHAT, BOB, false));
    await assertFails(setTyping(as(EVE), CHAT, EVE, true));
    await assertFails(setTyping(as(EVE), CHAT, BOB, true));
    await assertFails(setTyping(signedOut(), CHAT, BOB, true));
    await assertFails(updateDoc(chat(ALICE), { [`typing.${ALICE}`]: past }));
    await assertFails(updateDoc(chat(ALICE), { [`typing.${ALICE}`]: true }));
    await assertFails(updateDoc(chat(ALICE), { typing: deleteField() }));
    await assertFails(
      updateDoc(chat(ALICE), { [`typing.${ALICE}`]: serverTimestamp(), 'lastMessage.text': 'Hm' }),
    );
  });

  it('refuses deleting it, even by a member', async () => {
    await send(ALICE, BOB);
    await assertFails(deleteDoc(chat(ALICE)));
    await assertFails(deleteDoc(chat(EVE)));
  });
});

it('allows nothing outside conversations', async () => {
  await assertFails(getDoc(doc(as(ALICE), 'users', ALICE)));
  await assertFails(setDoc(doc(as(ALICE), 'users', ALICE), { name: 'Alice' }));
});
