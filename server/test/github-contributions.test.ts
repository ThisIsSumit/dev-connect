import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const redis = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock('../src/lib/redis.js', () => ({ redis }));

const { env } = await import('../src/lib/env.js');
const { getGitHubContributions, toActivity } =
  await import('../src/services/github-contributions.service.js');

const START = Date.parse('2026-01-04T00:00:00Z'); // A Sunday.
/** `weeks` weeks of one contribution a day; the last one has `lastDays` days. */
const calendar = (weeks: number, lastDays = 7) =>
  Array.from({ length: weeks }, (_, w) => ({
    contributionDays: Array.from({ length: w === weeks - 1 ? lastDays : 7 }, (_, d) => ({
      date: new Date(START + (w * 7 + d) * 86_400_000).toISOString().slice(0, 10),
      contributionCount: 1,
      contributionLevel: 'FOURTH_QUARTILE' as const,
    })),
  }));
const reply = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status });
const answer = (weeks: unknown) => ({
  data: { user: { contributionsCollection: { contributionCalendar: { weeks } } } },
});

const fetchMock = vi.fn();
beforeEach(() => {
  env.GITHUB_API_TOKEN = 'token';
  redis.get.mockReset().mockResolvedValue(null);
  redis.set.mockReset().mockResolvedValue('OK');
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  env.GITHUB_API_TOKEN = undefined;
  vi.unstubAllGlobals();
});

describe('toActivity', () => {
  it('keeps the last 20 weeks as columns and leaves the rest of this week empty', () => {
    const { counts, levels, total, from, to } = toActivity(calendar(53, 3));
    expect(counts).toHaveLength(140);
    expect(levels).toHaveLength(140);
    expect(total).toBe(19 * 7 + 3);
    expect(counts.slice(-5)).toEqual([1, 0, 0, 0, 0]);
    expect(levels.slice(-5)).toEqual([4, 0, 0, 0, 0]);
    expect(new Date(from).getUTCDay()).toBe(0);
    expect(new Date(to).getUTCDay()).toBe(2);
  });
});

describe('getGitHubContributions', () => {
  it('finds the account by its number, so a rename doesn’t matter, and caches the answer', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, { login: 'new-name' }))
      .mockResolvedValueOnce(reply(200, answer(calendar(53))));
    expect((await getGitHubContributions('42'))?.total).toBe(140);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://api.github.com/user/42');
    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(url).toBe('https://api.github.com/graphql');
    expect(JSON.parse(init.body as string).variables).toEqual({ login: 'new-name' });
    expect(init.headers).toMatchObject({ Authorization: 'Bearer token' });
    expect(redis.set).toHaveBeenCalledOnce();
  });

  it('serves a fresh copy without asking GitHub', async () => {
    redis.get.mockResolvedValue(JSON.stringify({ at: Date.now(), activity: { total: 7 } }));
    expect(await getGitHubContributions('42')).toEqual({ total: 7 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('serves an old copy while GitHub fails, and 502 without one', async () => {
    fetchMock.mockImplementation(async () => reply(500));
    redis.get.mockResolvedValue(JSON.stringify({ at: 0, activity: { total: 7 } }));
    expect(await getGitHubContributions('42')).toEqual({ total: 7 });
    redis.get.mockResolvedValue(null);
    await expect(getGitHubContributions('42')).rejects.toMatchObject({
      status: 502,
      code: 'GITHUB_UNAVAILABLE',
    });
  });

  it('is null without a token, or when the account is gone', async () => {
    fetchMock.mockResolvedValue(reply(404));
    expect(await getGitHubContributions('42')).toBeNull();
    env.GITHUB_API_TOKEN = undefined;
    fetchMock.mockClear();
    expect(await getGitHubContributions('42')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
