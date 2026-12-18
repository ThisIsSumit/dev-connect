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
vi.mock('../src/lib/redis.js', () => ({ redis }));
const rows = vi.hoisted(() => ({ limit: vi.fn() }));
vi.mock('../src/db/client.js', () => {
  const chain: Record<string, unknown> = { limit: rows.limit };
  for (const step of ['select', 'from', 'innerJoin', 'where', 'orderBy']) chain[step] = () => chain;
  return { db: chain };
});

const { forgetFollowingCache, followingCacheKey, readFollowingCache } =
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
