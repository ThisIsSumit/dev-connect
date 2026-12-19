import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  type Firestore,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import { describe, expect, it } from 'vitest';

import { CHAT_LIMITS, setMuted, setStatus } from '@/lib/chat';

import { ALICE, as, BOB, CHAT, signedOut, useRules } from './helpers';

useRules();

const past = Timestamp.fromMillis(Date.now() - 60_000);

describe('status', () => {
  const status = (db: Firestore, uid = ALICE) => doc(db, 'status', uid);

  it('is yours to write and anyone signed in can look it up', async () => {
    await assertSucceeds(setStatus(as(ALICE), ALICE, true));
    const seen = await assertSucceeds(getDoc(status(as(BOB))));
    expect(seen.data()).toEqual({ online: true, lastSeen: expect.any(Timestamp) });
    await assertSucceeds(setStatus(as(ALICE), ALICE, false));
    await assertFails(getDoc(status(signedOut())));
  });

  it('cannot be written by anyone else, listed or deleted', async () => {
    await setStatus(as(ALICE), ALICE, true);
    await assertFails(setStatus(as(BOB), ALICE, false));
    await assertFails(setStatus(signedOut(), ALICE, false));
    await assertFails(getDocs(collection(as(ALICE), 'status')));
    await assertFails(deleteDoc(status(as(ALICE))));
  });

  it.each([
    ['a made-up time', { online: true, lastSeen: past }],
    ['no time', { online: true }],
    ['no state', { lastSeen: serverTimestamp() }],
    ['a state that is not true or false', { online: 'yes', lastSeen: serverTimestamp() }],
    ['an extra field', { online: true, lastSeen: serverTimestamp(), mood: 'ok' }],
  ])('refuses %s', async (_name, data) => {
    await assertFails(setDoc(status(as(ALICE)), data));
  });
});

describe('muted chats', () => {
  const settings = (db: Firestore) => doc(db, 'chatSettings', ALICE);

  it('can be added and taken away', async () => {
    await assertSucceeds(setMuted(as(ALICE), ALICE, CHAT, true));
    await setMuted(as(ALICE), ALICE, CHAT, true);
    expect((await getDoc(settings(as(ALICE)))).data()).toEqual({ muted: [CHAT] });
    await assertSucceeds(setMuted(as(ALICE), ALICE, CHAT, false));
    expect((await getDoc(settings(as(ALICE)))).data()).toEqual({ muted: [] });
  });

  it('are nobody else’s business', async () => {
    await setMuted(as(ALICE), ALICE, CHAT, true);
    await assertFails(getDoc(settings(as(BOB))));
    await assertFails(getDoc(settings(signedOut())));
    await assertFails(setMuted(as(BOB), ALICE, CHAT, false));
    await assertFails(getDocs(collection(as(ALICE), 'chatSettings')));
  });

  it('refuses other fields, other types and endless lists', async () => {
    const write = (data: object) => setDoc(settings(as(ALICE)), data);
    await assertFails(write({ muted: [CHAT], admin: true }));
    await assertFails(write({ muted: CHAT }));
    await assertSucceeds(write({ muted: Array(CHAT_LIMITS.muted).fill('a') }));
    await assertFails(write({ muted: Array(CHAT_LIMITS.muted + 1).fill('a') }));
  });
});
