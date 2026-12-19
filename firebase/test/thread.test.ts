import { describe, expect, it, vi } from 'vitest';

import { findRepoLink, withRepoCard } from '@/features/messages/api/repo-link';
import {
  applyOlder,
  applyWindow,
  EMPTY_THREAD,
  type Entry,
  oldest,
  type ThreadState,
} from '@/features/messages/api/thread-state';

// The parts of the Messages feature that are plain functions. The app has no test runner of its own.

const PAGE = 3;
/** "5 4 3" → entries, newest first; "5*" is one the server doesn't have yet. */
const list = (ids: string): Entry<string>[] =>
  ids
    .split(' ')
    .filter(Boolean)
    .map((s) => ({ id: s.replace('*', ''), pending: s.endsWith('*'), value: s }));
const ids = (entries: readonly Entry<string>[]) => entries.map((e) => e.id).join(' ');
const live = (state: ThreadState<string>, next: string, fromCache = false) =>
  applyWindow(state, list(next), { fromCache, pageSize: PAGE });
const older = (state: ThreadState<string>, page: string, after: string) =>
  applyOlder(state, list(page), { after, pageSize: PAGE });
const all = (state: ThreadState<string>) => ids([...state.window, ...state.older]);

describe('thread', () => {
  it('has older messages when the first answer is a full page', () => {
    expect(live(EMPTY_THREAD, '9 8 7').hasOlder).toBe(true);
    expect(live(EMPTY_THREAD, '2 1').hasOlder).toBe(false);
  });

  it('waits for the server before deciding that', () => {
    const remembered = live(EMPTY_THREAD, '9 8 7', true);
    expect(remembered).toMatchObject({ hasOlder: false, synced: false });
    expect(live(remembered, '9 8 7')).toMatchObject({ hasOlder: true, synced: true });
  });

  it('keeps messages that newer ones push out', () => {
    let state = live(EMPTY_THREAD, '9 8 7');
    state = live(state, '10 9 8');
    state = live(state, '12 11 10');
    expect(all(state)).toBe('12 11 10 9 8 7');
    expect(state.hasOlder).toBe(true);
  });

  it('adds older pages until one is short', () => {
    let state = older(live(EMPTY_THREAD, '9 8 7'), '6 5 4', '7');
    expect(state.hasOlder).toBe(true);
    expect(oldest(state)?.id).toBe('4');
    state = older(state, '3', '4');
    expect(all(state)).toBe('9 8 7 6 5 4 3');
    expect(state.hasOlder).toBe(false);
  });

  it('starts over when so much arrived that the windows do not touch', () => {
    const before = older(live(EMPTY_THREAD, '9 8 7'), '6 5', '7');
    const state = live(before, '99 98 97');
    expect(all(state)).toBe('99 98 97');
    expect(state.hasOlder).toBe(true);
    // A page asked for before that would leave a hole.
    expect(older(state, '4 3', '5')).toBe(state);
  });

  it('shows a message once when sending it fails and an older one comes back', () => {
    let state = live(EMPTY_THREAD, '9 8 7');
    state = live(state, '10* 9 8');
    expect(all(state)).toBe('10 9 8 7');
    state = live(state, '9 8 7');
    expect(all(state)).toBe('9 8 7');
  });

  it('starts from an empty conversation', () => {
    let state = live(EMPTY_THREAD, '');
    state = live(state, '1*');
    state = live(state, '1');
    expect(all(state)).toBe('1');
    expect(state.hasOlder).toBe(false);
  });
});

describe('repository links', () => {
  it.each([
    ['https://github.com/mara/ferro-http', 'mara/ferro-http'],
    ['github.com/mara/ferro-http', 'mara/ferro-http'],
    ['Look: https://www.github.com/mara/ferro.http/', 'mara/ferro.http'],
    ['Have you seen https://github.com/mara/ferro-http?', 'mara/ferro-http'],
    ['It is in github.com/mara/ferro-http.', 'mara/ferro-http'],
    ['(https://github.com/mara/ferro-http.git)', 'mara/ferro-http'],
  ])('finds %j', (text, slug) => {
    const link = findRepoLink(text);
    expect(link && `${link.owner}/${link.name}`).toBe(slug);
  });

  it.each([
    'https://github.com/mara',
    'https://github.com/mara/ferro-http/issues/12',
    'https://github.com/mara/ferro-http?tab=readme',
    'https://github.com/mara/ferro-http#install',
    'https://github.com/topics/rust',
    'https://notgithub.com/mara/ferro',
    'https://evil.test/github.com/mara/ferro',
    'mara/ferro-http',
    '',
  ])('leaves %j alone', (text) => expect(findRepoLink(text)).toBeNull());

  const repo = { owner: 'mara', name: 'ferro', stars: 3 };
  const card = (text: string, lookup = vi.fn(async () => repo)) =>
    withRepoCard({ type: 'text', text }, lookup);

  it.each([
    ['github.com/mara/ferro', ''],
    ['Same trick: https://github.com/mara/ferro/', 'Same trick:'],
    ['https://github.com/mara/ferro this one', 'this one'],
    ['I think github.com/mara/ferro does it', 'I think github.com/mara/ferro does it'],
  ])('turns %j into a card with its caption', async (text, caption) => {
    expect(await card(text)).toEqual({ type: 'repo', repo, text: caption });
  });

  it('stays text when there is no link or no such repository', async () => {
    const text = 'github.com/mara/nope';
    expect(
      await card(
        text,
        vi.fn(() => Promise.reject(new Error('404'))),
      ),
    ).toEqual({
      type: 'text',
      text,
    });
    const lookup = vi.fn(async () => repo);
    await card('hello', lookup);
    expect(lookup).not.toHaveBeenCalled();
  });
});
