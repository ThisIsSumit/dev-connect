import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../src/app.js';
import { notFound } from '../src/lib/errors.js';

const svc = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  findProfileByFirebaseUid: vi.fn(),
  createPost: vi.fn(),
  fetchGitHubRepo: vi.fn(),
  eval: vi.fn(),
}));
vi.mock('../src/lib/firebase.js', () => ({ verifyIdToken: svc.verifyIdToken }));
vi.mock('../src/services/users.service.js', () => ({
  findProfileByFirebaseUid: svc.findProfileByFirebaseUid,
}));
vi.mock('../src/services/posts.service.js', () => ({ createPost: svc.createPost }));
vi.mock('../src/services/github-repos.service.js', () => ({
  fetchGitHubRepo: svc.fetchGitHubRepo,
}));
vi.mock('../src/lib/redis.js', () => ({ redis: { eval: svc.eval } }));

const app = createApp();
const alex = { id: '7a1c0f0e-0000-4000-8000-000000000001', handle: 'alexchen' };
const auth = { Authorization: 'Bearer good' };

/** The sliding window, in memory: entries per key within the last window. */
function fakeRedisWindow() {
  const hits = new Map<string, number[]>();
  svc.eval.mockImplementation(
    async (
      _script: string,
      _keys: number,
      key: string,
      now: number,
      windowMs: number,
      limit: number,
    ) => {
      const recent = (hits.get(key) ?? []).filter((t) => t > now - windowMs);
      const oldest = recent[0] ?? now;
      if (recent.length >= limit) return [-1, oldest + windowMs - now];
      recent.push(now);
      hits.set(key, recent);
      return [recent.length, (recent[0] ?? now) + windowMs - now];
    },
  );
}

beforeEach(() => {
  for (const fn of Object.values(svc)) fn.mockReset();
  svc.verifyIdToken.mockImplementation(async (token: string) => {
    if (token === 'good') return { uid: 'fb-alex' };
    throw Object.assign(new Error('bad'), { code: 'auth/argument-error' });
  });
  svc.findProfileByFirebaseUid.mockResolvedValue(alex);
  svc.createPost.mockImplementation(async (_author, input) => ({ id: 'p1', ...input }));
  fakeRedisWindow();
});

const post = (body: unknown) =>
  request(app)
    .post('/posts')
    .set(auth)
    .send(body as object);

describe('POST /posts', () => {
  it('needs a signed-in profile', async () => {
    expect((await request(app).post('/posts').send({ body: 'hi' })).status).toBe(401);
    svc.findProfileByFirebaseUid.mockResolvedValue(null);
    const res = await post({ body: 'hi' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PROFILE_REQUIRED');
  });

  it('creates a post with normalised tags', async () => {
    const res = await post({ body: '  Shipped it  ', tags: ['#Rust', 'rust', ' C++ ', 'next.js'] });
    expect(res.status).toBe(201);
    expect(svc.createPost).toHaveBeenCalledWith(
      { id: alex.id, firebaseUid: 'fb-alex' },
      { body: 'Shipped it', tags: ['rust', 'c++', 'next.js'] },
    );
  });

  it('allows 500 characters and refuses 501', async () => {
    expect((await post({ body: 'a'.repeat(500) })).status).toBe(201);
    expect((await post({ body: 'a'.repeat(501) })).status).toBe(400);
  });

  it.each([
    ['an empty body', { body: '   ' }],
    ['six tags', { body: 'x', tags: ['a', 'b', 'c', 'd', 'e', 'f'] }],
    ['a tag with spaces', { body: 'x', tags: ['two words'] }],
    ['an unknown key', { body: 'x', kind: 'question' }],
    [
      'an unknown language',
      { body: 'x', attachment: { type: 'code', language: 'cobol', code: 'x' } },
    ],
    ['blank code', { body: 'x', attachment: { type: 'code', language: 'go', code: ' \n ' } }],
    [
      'a filename with a folder',
      { body: 'x', attachment: { type: 'code', language: 'go', filename: 'a/b.go', code: 'x' } },
    ],
    [
      'an extreme aspect ratio',
      { body: 'x', attachment: { type: 'image', url: 'https://x.dev/a.png', aspectRatio: 9 } },
    ],
    [
      'a non-http image url',
      { body: 'x', attachment: { type: 'image', url: 'javascript:alert(1)', aspectRatio: 1 } },
    ],
    ['a bad repo owner', { body: 'x', attachment: { type: 'repo', owner: '-bad', name: 'x' } }],
    ['two attachment types', { body: 'x', attachment: { type: 'link', url: 'https://x.dev' } }],
  ])('rejects %s', async (_label, body) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(svc.createPost).not.toHaveBeenCalled();
  });

  it('passes each attachment through, cleaned up', async () => {
    await post({
      body: 'x',
      attachment: { type: 'code', language: 'go', filename: ' ', code: 'fmt.Println()\n\n' },
    });
    expect(svc.createPost.mock.calls[0]?.[1].attachment).toEqual({
      type: 'code',
      language: 'go',
      code: 'fmt.Println()',
    });
    await post({ body: 'x', attachment: { type: 'repo', owner: 'vercel', name: 'next.js.git' } });
    expect(svc.createPost.mock.calls[1]?.[1].attachment).toEqual({
      type: 'repo',
      owner: 'vercel',
      name: 'next.js',
    });
    await post({
      body: 'x',
      attachment: {
        type: 'image',
        url: 'https://res.cloudinary.com/demo/image/upload/v1/posts/fb-alex/x.jpg',
        aspectRatio: 1.5,
      },
    });
    expect(svc.createPost.mock.calls[2]?.[1].attachment).toMatchObject({ type: 'image', alt: '' });
  });

  it('allows 10 posts a minute, then answers 429 with Retry-After', async () => {
    for (let i = 0; i < 10; i++) {
      const res = await post({ body: `post ${i}` });
      expect(res.status).toBe(201);
      expect(res.headers['ratelimit-remaining']).toBe(String(9 - i));
    }
    const res = await post({ body: 'one too many' });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(svc.createPost).toHaveBeenCalledTimes(10);
  });

  it('limits each user separately', async () => {
    for (let i = 0; i < 10; i++) await post({ body: 'x' });
    svc.findProfileByFirebaseUid.mockResolvedValue({ id: 'someone-else', handle: 'mara' });
    expect((await post({ body: 'x' })).status).toBe(201);
  });

  it('lets posts through when Redis is down', async () => {
    svc.eval.mockRejectedValue(new Error('Connection is closed.'));
    expect((await post({ body: 'x' })).status).toBe(201);
  });
});

describe('GET /github/repos/:owner/:name', () => {
  it('returns the card and strips .git', async () => {
    svc.fetchGitHubRepo.mockResolvedValue({ owner: 'vercel', name: 'next.js', stars: 1 });
    const res = await request(app).get('/github/repos/vercel/next.js.git').set(auth);
    expect(res.status).toBe(200);
    expect(svc.fetchGitHubRepo).toHaveBeenCalledWith('vercel', 'next.js');
  });

  it('validates names and passes 404s through', async () => {
    expect((await request(app).get('/github/repos/a--b/x').set(auth)).status).toBe(400);
    expect((await request(app).get('/github/repos/ok/..').set(auth)).status).toBe(400);
    svc.fetchGitHubRepo.mockRejectedValue(
      notFound('No public GitHub repository a/b', 'REPO_NOT_FOUND'),
    );
    const res = await request(app).get('/github/repos/a/b').set(auth);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('REPO_NOT_FOUND');
  });

  it('needs a profile', async () => {
    expect((await request(app).get('/github/repos/a/b')).status).toBe(401);
  });
});
