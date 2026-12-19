import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  type Firestore,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { describe, expect, it } from 'vitest';

import { CHAT_LIMITS, editMessage, type MessageContent, sendMessage } from '@/lib/chat';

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

const IMAGE = 'https://res.cloudinary.com/demo/image/upload/v1/cat.jpg';
const REPO = { owner: 'ananya-rao', name: 'pocketledger', language: 'TypeScript', stars: 640 };
const past = Timestamp.fromMillis(Date.now() - 60_000);
const message = (db: Firestore, id: string) => doc(db, 'conversations', CHAT, 'messages', id);

describe('reading messages', () => {
  const thread = (db: Firestore) =>
    query(collection(db, 'conversations', CHAT, 'messages'), orderBy('createdAt', 'desc'));

  it('lets both members in, and nobody else', async () => {
    const id = await send(ALICE, BOB);
    for (const uid of [ALICE, BOB]) {
      await assertSucceeds(getDoc(message(as(uid), id)));
      expect((await assertSucceeds(getDocs(thread(as(uid))))).size).toBe(1);
    }
    for (const db of [as(EVE), signedOut()]) {
      await assertFails(getDoc(message(db, id)));
      await assertFails(getDocs(thread(db)));
    }
  });

  it('refuses searching every chat at once', async () => {
    await send(ALICE, BOB);
    await assertFails(getDocs(collectionGroup(as(ALICE), 'messages')));
  });
});

describe('sending', () => {
  it('never stores a message twice when it is sent again', async () => {
    const sendAgain = () =>
      sendMessage(as(ALICE), { from: ALICE, to: BOB, content: text('Hi'), id: 'same' }).sent;
    await assertSucceeds(sendAgain());
    await assertFails(sendAgain());
    expect((await stored(CHAT))?.['unread']).toEqual({ [ALICE]: 0, [BOB]: 1 });
  });

  it.each<[string, MessageContent]>([
    ['text', text('Saturday at 11?')],
    ['the longest text', text('a'.repeat(CHAT_LIMITS.text))],
    ['code', { type: 'code', code: '<FlashList />', lang: 'tsx', filename: 'FeedList.tsx' }],
    ['code with a caption', { type: 'code', code: 'x', lang: 'ts', text: 'Like this:' }],
    ['the longest code', { type: 'code', code: 'a'.repeat(CHAT_LIMITS.code), lang: 'ts' }],
    ['a repo with a caption', { type: 'repo', repo: REPO, text: 'Same trick:' }],
    ['a pinned repo without details', { type: 'repo', repo: { owner: 'a', name: 'b', stars: 0 } }],
    ['an image', { type: 'image', imageUrl: IMAGE }],
    ['a wide image', { type: 'image', imageUrl: IMAGE, aspectRatio: 1.5 }],
    ['a square image', { type: 'image', imageUrl: IMAGE, aspectRatio: 1 }],
  ])('accepts %s', async (_name, content) => {
    const id = await send(ALICE, BOB, content);
    expect(await stored(CHAT, 'messages', id)).toMatchObject({ ...content, senderId: ALICE });
    expect((await stored(CHAT))?.['lastMessage']).toEqual({
      id,
      senderId: ALICE,
      type: content.type,
      text: content.text ?? '',
    });
  });

  it('refuses outsiders and signed-out writers in an existing chat', async () => {
    await send(ALICE, BOB);
    for (const db of [as(EVE), signedOut()]) {
      await assertFails(rawSend(db, ALICE, BOB));
      await assertFails(
        rawSend(db, ALICE, BOB, { message: { senderId: EVE }, lastMessage: { senderId: EVE } }),
      );
    }
  });

  it.each([
    ['in the other member’s name', { senderId: BOB }],
    ['in a stranger’s name', { senderId: EVE }],
    ['with a made-up time', { createdAt: past }],
    ['with an unknown type', { type: 'video' }],
    ['with an extra field', { urgent: true }],
    ['without text', { text: '' }],
    ['with only spaces', { text: '   ' }],
    ['with text that is not a string', { text: 5 }],
    ['with too much text', { text: 'a'.repeat(CHAT_LIMITS.text + 1) }],
    ['as text with code attached', { code: 'x', lang: 'ts' }],
  ])('refuses a message %s', async (_name, fields) => {
    // The preview matches each time, so only the message itself can be what's refused.
    const lastMessage = Object.fromEntries(
      Object.entries(fields).filter(([key]) => ['senderId', 'type', 'text'].includes(key)),
    );
    await assertFails(rawSend(as(ALICE), ALICE, BOB, { message: fields, lastMessage }));
    await send(BOB, ALICE);
    await assertFails(rawSend(as(ALICE), ALICE, BOB, { message: fields, lastMessage }));
  });

  it.each([
    ['code without a language', { type: 'code', code: 'x' }],
    ['empty code', { type: 'code', code: ' ', lang: 'ts' }],
    ['too much code', { type: 'code', code: 'a'.repeat(CHAT_LIMITS.code + 1), lang: 'ts' }],
    ['a language that is not a string', { type: 'code', code: 'x', lang: ['ts'] }],
    ['an empty language', { type: 'code', code: 'x', lang: '' }],
    ['a long language', { type: 'code', code: 'x', lang: 'a'.repeat(31) }],
    ['a long file name', { type: 'code', code: 'x', lang: 'ts', filename: 'a'.repeat(81) }],
    ['code with an image', { type: 'code', code: 'x', lang: 'ts', imageUrl: IMAGE }],
    ['a repo without an owner', { type: 'repo', repo: { name: 'b', stars: 0 } }],
    ['a repo with negative stars', { type: 'repo', repo: { ...REPO, stars: -1 } }],
    ['a repo with an extra field', { type: 'repo', repo: { ...REPO, url: 'https://evil.test' } }],
    ['a repo with part of a star', { type: 'repo', repo: { ...REPO, stars: 1.5 } }],
    ['a repo with a long owner', { type: 'repo', repo: { ...REPO, owner: 'a'.repeat(101) } }],
    ['a repo without a name', { type: 'repo', repo: { ...REPO, name: '' } }],
    [
      'a repo with a long description',
      { type: 'repo', repo: { ...REPO, description: 'a'.repeat(1001) } },
    ],
    ['a repo with an odd language', { type: 'repo', repo: { ...REPO, language: 5 } }],
    ['a repo with an odd license', { type: 'repo', repo: { ...REPO, license: 5 } }],
    ['a repo with code', { type: 'repo', repo: REPO, code: 'x' }],
    ['a repo that is a string', { type: 'repo', repo: 'mara/ferro' }],
    ['an image message without one', { type: 'image' }],
    ['an image with code', { type: 'image', imageUrl: IMAGE, code: 'x' }],
    [
      'a very long image link',
      { type: 'image', imageUrl: IMAGE + 'a'.repeat(CHAT_LIMITS.imageUrl) },
    ],
    ['an image too wide', { type: 'image', imageUrl: IMAGE, aspectRatio: 5.1 }],
    ['an image too tall', { type: 'image', imageUrl: IMAGE, aspectRatio: 0.1 }],
    ['an image with a text ratio', { type: 'image', imageUrl: IMAGE, aspectRatio: '1' }],
    ['an image from elsewhere', { type: 'image', imageUrl: 'https://evil.test/cat.jpg' }],
    [
      'a look-alike image host',
      { type: 'image', imageUrl: 'https://res.cloudinary.com.evil.test/x' },
    ],
    ['an image without https', { type: 'image', imageUrl: IMAGE.replace('https', 'http') }],
  ])('refuses %s', (_name, { type, ...fields }) =>
    assertFails(
      rawSend(as(ALICE), ALICE, BOB, {
        message: { text: 'Hi', type, ...fields },
        lastMessage: { type },
      }),
    ),
  );

  it('refuses a message on its own, without updating the conversation', async () => {
    const fields = { type: 'text', text: 'Hi', senderId: ALICE, createdAt: serverTimestamp() };
    await assertFails(setDoc(message(as(ALICE), 'sneaky'), fields));
    await send(ALICE, BOB);
    await assertFails(setDoc(message(as(ALICE), 'sneaky'), fields));
  });

  it('refuses two messages counted as one', () => {
    const db = as(ALICE);
    return assertFails(
      rawSend(db, ALICE, BOB, {
        also: (batch) =>
          batch.set(message(db, 'second'), {
            type: 'text',
            text: 'Hidden',
            senderId: ALICE,
            createdAt: serverTimestamp(),
          }),
      }),
    );
  });

  it.each([
    ['says something else', { text: 'Something else' }],
    ['names another sender', { senderId: BOB }],
    ['has another type', { type: 'code' }],
    ['has an extra field', { urgent: true }],
  ])('refuses a preview that %s', (_name, lastMessage) =>
    assertFails(rawSend(as(ALICE), ALICE, BOB, { lastMessage })),
  );

  it('refuses not counting it as unread in an existing chat', async () => {
    await send(ALICE, BOB);
    for (const count of [0, 1, 3])
      await assertFails(
        rawSend(as(ALICE), ALICE, BOB, { conversation: { unread: { [ALICE]: 0, [BOB]: count } } }),
      );
  });
});

describe('editing', () => {
  it('lets the sender change the last message, and its preview', async () => {
    const id = await send(ALICE, BOB, text('Sturday?'));
    await assertSucceeds(editMessage(as(ALICE), CHAT, id, text('Saturday?')));
    expect(await stored(CHAT, 'messages', id)).toMatchObject({ text: 'Saturday?' });
    expect(await stored(CHAT)).toMatchObject({
      lastMessage: { id, text: 'Saturday?' },
      unread: { [BOB]: 1 },
    });
  });

  it('leaves the preview alone for an older message', async () => {
    const id = await send(ALICE, BOB, text('One'));
    await send(BOB, ALICE, text('Two'));
    await assertSucceeds(editMessage(as(ALICE), CHAT, id, text('Uno')));
    expect(await stored(CHAT)).toMatchObject({ lastMessage: { text: 'Two' } });
  });

  it('can take a caption off', async () => {
    const code = { type: 'code', code: 'x', lang: 'ts' } as const;
    const id = await send(ALICE, BOB, { ...code, text: 'Look' });
    await assertSucceeds(editMessage(as(ALICE), CHAT, id, code));
    expect(await stored(CHAT, 'messages', id)).not.toHaveProperty('text');
    expect(await stored(CHAT)).toMatchObject({ lastMessage: { text: '' } });
  });

  it('refuses everyone but the sender', async () => {
    const id = await send(ALICE, BOB);
    await send(ALICE, BOB);
    for (const db of [as(BOB), as(EVE), signedOut()])
      await assertFails(updateDoc(message(db, id), { text: 'Changed' }));
  });

  it.each([
    ['the sender', { senderId: BOB }],
    ['the time', { createdAt: serverTimestamp() }],
    ['the type', { type: 'image', imageUrl: IMAGE }],
    ['in an extra field', { pinned: true }],
    ['the text to nothing', { text: '' }],
    ['the text past the limit', { text: 'a'.repeat(CHAT_LIMITS.text + 1) }],
  ])('refuses the sender changing %s', async (_name, change) => {
    const id = await send(ALICE, BOB);
    await send(ALICE, BOB); // Not the last message, so the preview isn't the reason.
    await assertSucceeds(updateDoc(message(as(ALICE), id), { text: 'Fine' }));
    await assertFails(updateDoc(message(as(ALICE), id), change));
  });

  it('refuses changing the last message without its preview', async () => {
    const id = await send(ALICE, BOB);
    await assertFails(updateDoc(message(as(ALICE), id), { text: 'Changed' }));
  });

  it('refuses sending an existing message again', async () => {
    const id = await send(ALICE, BOB);
    await assertFails(
      updateDoc(doc(as(ALICE), 'conversations', CHAT), {
        updatedAt: serverTimestamp(),
        [`unread.${BOB}`]: 2,
        [`readAt.${ALICE}`]: serverTimestamp(),
        'lastMessage.id': id,
      }),
    );
  });
});

it('refuses deleting messages, even your own', async () => {
  const id = await send(ALICE, BOB);
  for (const db of [as(ALICE), as(BOB), as(EVE), signedOut()])
    await assertFails(deleteDoc(message(db, id)));
});
