import { beforeEach, describe, expect, it, vi } from 'vitest';

const redis = vi.hoisted(() => ({
  exists: vi.fn(),
  zrange: vi.fn(),
  zcard: vi.fn(),
  expire: vi.fn(),
  set: vi.fn(),
  del: vi.fn(),
  eval: vi.fn(),
}));
const pipeline = vi.hoisted(() => ({ eval: vi.fn(), exec: vi.fn() }));
vi.mock('../src/lib/redis.js', () => ({ redis: { ...redis, pipeline: () => pipeline } }));
const rows = vi.hoisted(() => ({ limit: vi.fn(), all: vi.fn() }));
vi.mock('../src/db/client.js', () => {
  const chain: Record<string, unknown> = {
    limit: rows.limit,
    // Awaiting a query without a limit.
    then: (resolve: (value: unknown) => void) => resolve(rows.all()),
  };
  for (const step of ['select', 'from', 'innerJoin', 'where', 'orderBy']) chain[step] = () => chain;
  return { db: chain };
});

const { fanOutPost, forgetFollowingCache, followingCacheKey, readFollowingCache } =
  await import('../src/services/following-cache.service.js');

const post = { id: '00000000-0000-4000-8000-000000000001', at: '2026-12-18T10:00:00.000000Z' };
const score = String(Date.parse(post.at) * 1000);

beforeEach(() => {
  for (const fn of Object.values(redis)) fn.mockReset();
  redis.exists.mockResolvedValue(0);
  redis.eval.mockResolvedValue(1);
  redis.zrange.mockResolvedValue([post.id, score, '~', '-inf']);
  redis.zcard.mockResolvedValue(2);
  rows.limit.mockReset().mockResolvedValue([post]);
  rows.all.mockReset();
  pipeline.eval.mockReset();
  pipeline.exec.mockReset().mockResolvedValue([[null, 1]]);
});

describe('fanOutPost', () => {
  const author = { authorId: 'a1', at: post.at, followers: 2 };

  it('adds the post to each follower’s cache, the same way every time', async () => {
    for (let run = 0; run < 2; run++) {
      rows.all.mockReturnValueOnce([author]).mockReturnValueOnce([{ id: 'u1' }, { id: 'u2' }]);
      await fanOutPost(post.id);
    }
    const [first, second, ...again] = pipeline.eval.mock.calls;
    expect(first?.slice(1, 5)).toEqual([1, followingCacheKey('u1'), Number(score), post.id]);
    expect(second?.[2]).toBe(followingCacheKey('u2'));
    expect(again).toEqual([first, second]);
  });

  it.each([
    ['a deleted post', []],
    ['nobody to tell', [{ ...author, followers: 0 }]],
    ['an author too big to fan out', [{ ...author, followers: 5_000 }]],
  ])('does nothing for %s', async (_label, found) => {
    rows.all.mockReturnValueOnce(found);
    await fanOutPost(post.id);
    expect(pipeline.exec).not.toHaveBeenCalled();
  });

  it('throws when one cache fails, so the job is retried', async () => {
    rows.all.mockReturnValueOnce([author]).mockReturnValueOnce([{ id: 'u1' }, { id: 'u2' }]);
    pipeline.exec.mockResolvedValue([
      [null, 1],
      [new Error('READONLY'), null],
    ]);
    await expect(fanOutPost(post.id)).rejects.toThrow('READONLY');
  });
});

describe('readFollowingCache', () => {
  it('builds a missing cache and reads it', async () => {
    expect(await readFollowingCache('u1', null, 21)).toEqual({ keys: [post], complete: true });
    expect(redis.eval.mock.calls[0]).toEqual(
      expect.arrayContaining([followingCacheKey('u1'), '-inf', '~', post.id]),
    );
  });

  it('falls back to Postgres when a follow overtakes the build', async () => {
    redis.eval.mockResolvedValue(0);
    expect(await readFollowingCache('u1', null, 21)).toBeNull();
  });

  it('falls back when the cache is dropped mid-read, instead of showing an empty feed', async () => {
    redis.exists.mockResolvedValue(1);
    redis.zrange.mockResolvedValue([]);
    redis.zcard.mockResolvedValue(0);
    expect(await readFollowingCache('u1', null, 21)).toBeNull();
  });
});

describe('forgetFollowingCache', () => {
  it('deletes the cache and the mark of a build in progress', async () => {
    await forgetFollowingCache('u1');
    expect(redis.del).toHaveBeenCalledWith(followingCacheKey('u1'), 'feed:following:build:u1');
  });

  it('does not throw without Redis', async () => {
    redis.del.mockRejectedValue(new Error('down'));
    await expect(forgetFollowingCache('u1')).resolves.toBeUndefined();
  });
});
