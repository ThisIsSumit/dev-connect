import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  compareKeys,
  decodePostCursor,
  encodePostCursor,
  keyMicros,
  microsToIso,
} from '../src/lib/post-cursor.js';

const svc = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  findProfileByFirebaseUid: vi.fn(),
  followingFeed: vi.fn(),
  forYouFeed: vi.fn(),
  questionsFeed: vi.fn(),
  newPostCount: vi.fn(),
}));
vi.mock('../src/lib/firebase.js', () => ({ verifyIdToken: svc.verifyIdToken }));
vi.mock('../src/services/users.service.js', () => ({
  findProfileByFirebaseUid: svc.findProfileByFirebaseUid,
}));
vi.mock('../src/services/feed.service.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  followingFeed: svc.followingFeed,
  forYouFeed: svc.forYouFeed,
  questionsFeed: svc.questionsFeed,
  newPostCount: svc.newPostCount,
}));

const { createApp } = await import('../src/app.js');
const { skillTag } = await import('../src/lib/skill-tag.js');
const { forYouScore, mergePostKeys, SKILL_BOOST } = await import('../src/services/feed.service.js');

const alex = { id: '7a1c0f0e-0000-4000-8000-000000000001', handle: 'alexchen' };
const auth = { Authorization: 'Bearer good' };
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const key = (at: string, n: number) => ({ at, id: id(n) });

beforeEach(() => {
  for (const fn of Object.values(svc)) fn.mockReset();
  svc.verifyIdToken.mockImplementation(async (token: string) => {
    if (token === 'good') return { uid: 'fb-alex' };
    throw Object.assign(new Error('bad'), { code: 'auth/argument-error' });
  });
  svc.findProfileByFirebaseUid.mockResolvedValue(alex);
  const page = { items: [], nextCursor: null, asOf: '2026-12-18T10:00:00.000Z' };
  svc.followingFeed.mockResolvedValue(page);
  svc.forYouFeed.mockResolvedValue(page);
  svc.questionsFeed.mockResolvedValue(page);
  svc.newPostCount.mockResolvedValue(3);
});

describe('post cursors', () => {
  it('keeps microseconds, which a JS Date would drop', () => {
    const at = '2026-12-18T10:00:00.123456Z';
    expect(keyMicros(at)).toBe(Date.parse('2026-12-18T10:00:00Z') * 1000 + 123456);
    expect(microsToIso(keyMicros(at))).toBe(at);
    expect(microsToIso(keyMicros('2026-12-18T10:00:00.120Z'))).toBe('2026-12-18T10:00:00.120000Z');
    expect(keyMicros('2026-12-18T10:00:00Z')).toBe(Date.parse('2026-12-18T10:00:00Z') * 1000);
  });

  it('round-trips and still reads millisecond cursors', () => {
    const k = key('2026-12-18T10:00:00.123456Z', 1);
    expect(decodePostCursor(encodePostCursor(k))).toEqual(k);
    const old = Buffer.from(`2026-12-18T10:00:00.123Z|${id(2)}`).toString('base64url');
    expect(decodePostCursor(old)).toEqual(key('2026-12-18T10:00:00.123Z', 2));
  });

  it.each(['', 'nope', Buffer.from('2026-12-18|x').toString('base64url')])(
    'refuses %j with 400 INVALID_CURSOR',
    (cursor) => {
      expect(() => decodePostCursor(cursor)).toThrow(
        expect.objectContaining({ status: 400, code: 'INVALID_CURSOR' }),
      );
    },
  );

  it('orders newest first, then by id descending', () => {
    const keys = [
      key('2026-12-18T10:00:00.000001Z', 1),
      key('2026-12-18T10:00:00.000002Z', 1),
      key('2026-12-18T10:00:00.000001Z', 2),
    ];
    expect([...keys].sort(compareKeys)).toEqual([keys[1], keys[2], keys[0]]);
  });
});

describe('mergePostKeys', () => {
  it('merges cached and big-author posts newest first, without duplicates', () => {
    const cached = [key('2026-12-18T10:00:05Z', 5), key('2026-12-18T10:00:02Z', 2)];
    const big = [
      key('2026-12-18T10:00:06Z', 6),
      key('2026-12-18T10:00:05Z', 5),
      key('2026-12-18T10:00:01Z', 1),
    ];
    expect(mergePostKeys(cached, big, 3).map((k) => k.id)).toEqual([id(6), id(5), id(2)]);
    expect(mergePostKeys(cached, [], 10)).toEqual(cached);
  });
});

describe('For you score', () => {
  const base = { likes: 0, comments: 0, reposts: 0, hoursOld: 0, matchesSkills: false };

  it('weights likes 1, comments 2 and reposts 3', () => {
    const like = forYouScore({ ...base, likes: 6 });
    expect(forYouScore({ ...base, comments: 3 })).toBe(like);
    expect(forYouScore({ ...base, reposts: 2 })).toBe(like);
  });

  it('decays with age and boosts skill matches', () => {
    const fresh = forYouScore({ ...base, likes: 10 });
    expect(forYouScore({ ...base, likes: 10, hoursOld: 24 })).toBeLessThan(fresh / 10);
    expect(forYouScore({ ...base, likes: 10, matchesSkills: true })).toBeCloseTo(
      fresh * SKILL_BOOST,
    );
    // A new post with nothing yet still scores, so it can surface.
    expect(forYouScore(base)).toBeGreaterThan(0);
  });

  it('matches skills to tags the way tags are stored', () => {
    expect(['React Native', ' TypeScript ', '#Go', 'C++'].map(skillTag)).toEqual([
      'react-native',
      'typescript',
      'go',
      'c++',
    ]);
  });
});

describe('/feed routes', () => {
  const app = createApp();

  it.each(['following', 'for-you', 'questions'])('GET /feed/%s needs a profile', async (tab) => {
    expect((await request(app).get(`/feed/${tab}`)).status).toBe(401);
    svc.findProfileByFirebaseUid.mockResolvedValue(null);
    expect((await request(app).get(`/feed/${tab}`).set(auth)).body.error.code).toBe(
      'PROFILE_REQUIRED',
    );
  });

  it('passes the viewer and cursor to each feed', async () => {
    const res = await request(app).get('/feed/following?cursor=abc').set(auth);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.body).toEqual({ items: [], nextCursor: null, asOf: '2026-12-18T10:00:00.000Z' });
    expect(svc.followingFeed).toHaveBeenCalledWith(alex.id, 'abc');
    await request(app).get('/feed/for-you').set(auth);
    expect(svc.forYouFeed).toHaveBeenCalledWith(alex.id, undefined);
    await request(app).get('/feed/questions').set(auth);
    expect(svc.questionsFeed).toHaveBeenCalledWith(alex.id, undefined);
  });

  it('counts new posts since a page’s asOf', async () => {
    const res = await request(app)
      .get('/feed/for-you/new-count?since=2026-12-18T10:00:00.123456Z')
      .set(auth);
    expect(res.body).toEqual({ count: 3 });
    expect(svc.newPostCount).toHaveBeenCalledWith(
      alex.id,
      'for-you',
      '2026-12-18T10:00:00.123456Z',
    );
  });

  it.each([
    '/feed/following/new-count',
    '/feed/following/new-count?since=yesterday',
    '/feed/everything/new-count?since=2026-12-18T10:00:00Z',
  ])('refuses %s', async (path) => {
    expect((await request(app).get(path).set(auth)).status).toBe(400);
    expect(svc.newPostCount).not.toHaveBeenCalled();
  });
});
