import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const redis = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock('../src/lib/redis.js', () => ({ redis }));

const { fetchGitHubRepo } = await import('../src/services/github-repos.service.js');

const github = {
  name: 'next.js',
  owner: { login: 'vercel' },
  description: 'The React Framework',
  language: 'JavaScript',
  stargazers_count: 130000,
  license: { spdx_id: 'MIT' },
  private: false,
};
const reply = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const fetchMock = vi.fn();
beforeEach(() => {
  redis.get.mockReset().mockResolvedValue(null);
  redis.set.mockReset().mockResolvedValue('OK');
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('fetchGitHubRepo', () => {
  it('maps GitHub’s repo to a card and caches it', async () => {
    fetchMock.mockResolvedValue(reply(200, github));
    await expect(fetchGitHubRepo('Vercel', 'Next.js')).resolves.toEqual({
      owner: 'vercel',
      name: 'next.js',
      description: 'The React Framework',
      language: 'JavaScript',
      stars: 130000,
      license: 'MIT',
    });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      'https://api.github.com/repos/Vercel/Next.js',
    );
    expect(redis.set).toHaveBeenCalledWith(
      'github:repo:vercel/next.js',
      expect.any(String),
      'EX',
      600,
    );
  });

  it('serves the cache without calling GitHub', async () => {
    redis.get.mockResolvedValue(JSON.stringify({ owner: 'vercel', name: 'next.js', stars: 1 }));
    await expect(fetchGitHubRepo('vercel', 'next.js')).resolves.toMatchObject({ stars: 1 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('still works when Redis is down', async () => {
    redis.get.mockRejectedValue(new Error('down'));
    redis.set.mockRejectedValue(new Error('down'));
    fetchMock.mockResolvedValue(
      reply(200, { ...github, license: { spdx_id: 'NOASSERTION' }, description: null }),
    );
    const repo = await fetchGitHubRepo('vercel', 'next.js');
    expect(repo).not.toHaveProperty('license');
    expect(repo).not.toHaveProperty('description');
  });

  it.each([
    [404, 404, 'REPO_NOT_FOUND'],
    [403, 503, 'GITHUB_RATE_LIMITED'],
    [429, 503, 'GITHUB_RATE_LIMITED'],
    [500, 502, 'GITHUB_UNAVAILABLE'],
  ])('GitHub %i → %i %s', async (status, expected, code) => {
    fetchMock.mockResolvedValue(reply(status));
    await expect(fetchGitHubRepo('a', 'b')).rejects.toMatchObject({ status: expected, code });
    expect(redis.set).not.toHaveBeenCalled();
  });

  it('treats private repos as missing, and network failures as 502', async () => {
    fetchMock.mockResolvedValue(reply(200, { ...github, private: true }));
    await expect(fetchGitHubRepo('a', 'b')).rejects.toMatchObject({ code: 'REPO_NOT_FOUND' });
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(fetchGitHubRepo('a', 'b')).rejects.toMatchObject({ status: 502 });
  });
});
