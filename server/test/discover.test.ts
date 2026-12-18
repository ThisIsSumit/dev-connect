import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  decodeOffsetCursor,
  encodeOffsetCursor,
  MAX_SEARCH_TERMS,
  searchTerms,
} from '../src/lib/search-query.js';

const svc = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  findProfileByFirebaseUid: vi.fn(),
  suggestPeople: vi.fn(),
  trendingTags: vi.fn(),
  searchPeople: vi.fn(),
  searchPosts: vi.fn(),
  searchTags: vi.fn(),
  tagFeed: vi.fn(),
  eval: vi.fn(),
}));
vi.mock('../src/lib/firebase.js', () => ({ verifyIdToken: svc.verifyIdToken }));
vi.mock('../src/services/users.service.js', () => ({
  findProfileByFirebaseUid: svc.findProfileByFirebaseUid,
}));
vi.mock('../src/services/discover.service.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  suggestPeople: svc.suggestPeople,
  trendingTags: svc.trendingTags,
}));
vi.mock('../src/services/search.service.js', () => ({
  SEARCH_TYPES: ['people', 'posts', 'tags'],
  searchPeople: svc.searchPeople,
  searchPosts: svc.searchPosts,
  searchTags: svc.searchTags,
}));
vi.mock('../src/services/feed.service.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  tagFeed: svc.tagFeed,
}));
vi.mock('../src/lib/redis.js', () => ({ redis: { eval: svc.eval } }));

const { createApp } = await import('../src/app.js');
const { suggestionReason } = await import('../src/services/discover.service.js');
const { topicSpellings } = await import('../src/services/discover-filters.js');

const app = createApp();
const alex = { id: '7a1c0f0e-0000-4000-8000-000000000001', handle: 'alexchen' };
const auth = { Authorization: 'Bearer good' };
const page = { items: [], nextCursor: null };
const get = (path: string) => request(app).get(path).set(auth);

beforeEach(() => {
  for (const fn of Object.values(svc)) fn.mockReset();
  svc.verifyIdToken.mockResolvedValue({ uid: 'fb-alex' });
  svc.findProfileByFirebaseUid.mockResolvedValue(alex);
  svc.eval.mockResolvedValue([1, 60_000]);
  svc.suggestPeople.mockResolvedValue([]);
  svc.trendingTags.mockResolvedValue([{ tag: 'rust', posts: 3 }]);
  for (const fn of [svc.searchPeople, svc.searchPosts, svc.searchTags, svc.tagFeed])
    fn.mockResolvedValue(page);
});

describe('GET /discover/people', () => {
  it('asks for 20, for the viewer', async () => {
    const res = await get('/discover/people');
    expect(res.status).toBe(200);
    expect(svc.suggestPeople).toHaveBeenCalledWith(alex.id, { limit: 20 });
  });

  it('passes the filter chips on', async () => {
    await get('/discover/people?topic=React-Native&openToWork=true&remote=true&limit=5');
    expect(svc.suggestPeople).toHaveBeenCalledWith(alex.id, {
      topic: 'react-native',
      openToWork: true,
      remote: true,
      limit: 5,
    });
  });

  it('needs a signed-in user', async () => {
    expect((await request(app).get('/discover/people')).status).toBe(401);
  });

  it.each([
    [{ shared: [], mutual: 4, via: 'Mara Okafor', active: 1 }, 'Followed by Mara and 3 others'],
    [{ shared: ['Go'], mutual: 2, via: 'Lea Kim', active: 0 }, 'Followed by Lea and 1 other'],
    [{ shared: ['Go'], mutual: 1, via: 'Lea Kim', active: 0 }, 'Followed by Lea'],
    [{ shared: ['Go', 'SQL', 'C'], mutual: 0, via: null, active: 2 }, 'Also works with Go and SQL'],
    [{ shared: [], mutual: 0, via: null, active: 2 }, 'Active recently'],
    [{ shared: [], mutual: 0, via: null, active: 0 }, 'Popular on DevConnect'],
  ])('explains %j', (row, reason) => {
    expect(suggestionReason(row)).toBe(reason);
  });
});

it('GET /discover/trending-tags returns the top 10', async () => {
  const res = await get('/discover/trending-tags');
  expect(res.body).toEqual([{ tag: 'rust', posts: 3 }]);
  expect(svc.trendingTags).toHaveBeenCalledWith({ limit: 10 });
});

describe('GET /search', () => {
  it.each([
    ['people', svc.searchPeople],
    ['posts', svc.searchPosts],
    ['tags', svc.searchTags],
  ])('searches %s', async (type, search) => {
    const res = await get(`/search?q=%20rust%20&type=${type}&cursor=abc&openToWork=true`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(page);
    expect(search).toHaveBeenCalledWith('rust', {
      viewerId: alex.id,
      cursor: 'abc',
      openToWork: true,
    });
  });

  it.each(['?type=people', '?q=%20&type=people', '?q=rust', '?q=rust&type=jobs'])(
    'refuses %s',
    async (query) => {
      expect((await get(`/search${query}`)).status).toBe(400);
    },
  );

  it('is rate limited', async () => {
    svc.eval.mockResolvedValue([-1, 5_000]);
    expect((await get('/search?q=rust&type=people')).status).toBe(429);
  });
});

describe('GET /feed/tags/:tag', () => {
  it('normalises the tag', async () => {
    const res = await get('/feed/tags/%23C%2B%2B?cursor=abc');
    expect(res.status).toBe(200);
    expect(svc.tagFeed).toHaveBeenCalledWith(alex.id, 'c++', 'abc');
  });

  it('refuses something that is not a tag', async () => {
    expect((await get('/feed/tags/not%20a%20tag')).status).toBe(400);
  });
});

describe('search helpers', () => {
  it.each([
    ['@Priya.codes', ['priya', 'codes']],
    ['  C++ ', ['c']],
    ['Tomás Silva', ['tomás', 'silva']],
    ["it's :* & | ! <->", ['it', 's']],
    ['#++', []],
  ])('splits %j', (q, terms) => {
    expect(searchTerms(q)).toEqual(terms);
  });

  it('caps the number of words', () => {
    expect(searchTerms('a '.repeat(50))).toHaveLength(MAX_SEARCH_TERMS);
  });

  it('matches both spellings of a topic', () => {
    expect(topicSpellings('react-native')).toEqual(['react-native', 'reactnative']);
    expect(topicSpellings('go')).toEqual(['go']);
  });

  it('round-trips offset cursors and refuses others', () => {
    expect(decodeOffsetCursor(encodeOffsetCursor(40) ?? '')).toBe(40);
    expect(decodeOffsetCursor(undefined)).toBe(0);
    expect(encodeOffsetCursor(5_000)).toBeNull();
    for (const bad of ['', 'nope', Buffer.from('o|9999').toString('base64url')]) {
      expect(() => decodeOffsetCursor(bad)).toThrow(
        expect.objectContaining({ status: 400, code: 'INVALID_CURSOR' }),
      );
    }
  });
});
