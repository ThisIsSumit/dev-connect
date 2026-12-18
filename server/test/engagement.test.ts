import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { notFound } from '../src/lib/errors.js';

const svc = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  findProfileByFirebaseUid: vi.fn(),
  getPost: vi.fn(),
  setReaction: vi.fn(),
  listComments: vi.fn(),
  createComment: vi.fn(),
  listBookmarks: vi.fn(),
  eval: vi.fn(),
}));
vi.mock('../src/lib/firebase.js', () => ({ verifyIdToken: svc.verifyIdToken }));
vi.mock('../src/services/users.service.js', () => ({
  findProfileByFirebaseUid: svc.findProfileByFirebaseUid,
}));
vi.mock('../src/services/posts.service.js', () => ({ getPost: svc.getPost }));
vi.mock('../src/services/post-engagement.service.js', () => ({
  REACTIONS: ['like', 'repost', 'bookmark'],
  setReaction: svc.setReaction,
  listComments: svc.listComments,
  createComment: svc.createComment,
  listBookmarks: svc.listBookmarks,
}));
vi.mock('../src/lib/redis.js', () => ({ redis: { eval: svc.eval } }));

const { createApp } = await import('../src/app.js');
const { COMMENTS_PER_MINUTE, COMMENT_MAX_LENGTH } = await import('../src/routes/posts.js');

const app = createApp();
const alex = { id: '7a1c0f0e-0000-4000-8000-000000000001', handle: 'alexchen' };
const auth = { Authorization: 'Bearer good' };
const postId = '0f8e6c52-6a4f-4c4e-9a52-2d7d3f1b0c11';
const missing = () => notFound('That post no longer exists', 'POST_NOT_FOUND');

beforeEach(() => {
  for (const fn of Object.values(svc)) fn.mockReset();
  svc.verifyIdToken.mockImplementation(async (token: string) => {
    if (token === 'good') return { uid: 'fb-alex' };
    throw Object.assign(new Error('bad'), { code: 'auth/argument-error' });
  });
  svc.findProfileByFirebaseUid.mockResolvedValue(alex);
  // Rate limits: always room left, unless a test says otherwise.
  svc.eval.mockResolvedValue([1, 60_000]);
  svc.setReaction.mockImplementation(async (_r, _u, _p, active: boolean) => ({
    active,
    count: active ? 1 : 0,
  }));
  svc.listComments.mockResolvedValue({ items: [], nextCursor: null });
  svc.createComment.mockImplementation(async (id: string, authorId: string, body: string) => ({
    id: 'c1',
    postId: id,
    author: { id: authorId },
    body,
    createdAt: '2026-12-18T10:00:00.000Z',
  }));
  svc.listBookmarks.mockResolvedValue({ items: [], nextCursor: null });
});

describe('likes, reposts and bookmarks', () => {
  it.each(['like', 'repost', 'bookmark'] as const)('POST and DELETE /posts/:id/%s', async (r) => {
    const on = await request(app).post(`/posts/${postId}/${r}`).set(auth);
    expect(on.status).toBe(200);
    expect(on.body).toEqual({ active: true, count: 1 });
    expect(svc.setReaction).toHaveBeenLastCalledWith(r, alex.id, postId, true);

    const off = await request(app).delete(`/posts/${postId}/${r}`).set(auth);
    expect(off.status).toBe(200);
    expect(off.body).toEqual({ active: false, count: 0 });
    expect(svc.setReaction).toHaveBeenLastCalledWith(r, alex.id, postId, false);
  });

  it('needs a signed-in user', async () => {
    const res = await request(app).post(`/posts/${postId}/like`);
    expect(res.status).toBe(401);
    expect(svc.setReaction).not.toHaveBeenCalled();
  });

  it('refuses an id that is not a uuid', async () => {
    const res = await request(app).post('/posts/nope/like').set(auth);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('passes on 404 POST_NOT_FOUND', async () => {
    svc.setReaction.mockRejectedValue(missing());
    const res = await request(app).post(`/posts/${postId}/bookmark`).set(auth);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('POST_NOT_FOUND');
  });

  it('is rate limited', async () => {
    svc.eval.mockResolvedValue([-1, 5_000]);
    const res = await request(app).post(`/posts/${postId}/like`).set(auth);
    expect(res.status).toBe(429);
    expect(res.headers['retry-after']).toBe('5');
  });
});

describe('GET /posts/:id', () => {
  it('returns the post for the viewer', async () => {
    svc.getPost.mockResolvedValue({ id: postId });
    const res = await request(app).get(`/posts/${postId}`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: postId });
    expect(svc.getPost).toHaveBeenCalledWith(postId, alex.id);
  });

  it('404s for a missing post', async () => {
    svc.getPost.mockRejectedValue(missing());
    const res = await request(app).get(`/posts/${postId}`).set(auth);
    expect(res.status).toBe(404);
  });
});

describe('comments', () => {
  it('lists a page, passing the cursor on', async () => {
    const res = await request(app).get(`/posts/${postId}/comments?cursor=abc`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], nextCursor: null });
    expect(svc.listComments).toHaveBeenCalledWith(postId, { viewerId: alex.id, cursor: 'abc' });
    expect(res.headers['cache-control']).toBe('private, no-store');
  });

  it('adds one, trimmed, with 201', async () => {
    const res = await request(app)
      .post(`/posts/${postId}/comments`)
      .set(auth)
      .send({ body: '  Nice one  ' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: 'c1', postId, body: 'Nice one' });
    expect(svc.createComment).toHaveBeenCalledWith(postId, alex.id, 'Nice one');
  });

  it.each([
    ['an empty body', { body: '   ' }],
    ['a long body', { body: 'x'.repeat(COMMENT_MAX_LENGTH + 1) }],
    ['unknown fields', { body: 'hi', extra: 1 }],
  ])('refuses %s', async (_name, payload) => {
    const res = await request(app).post(`/posts/${postId}/comments`).set(auth).send(payload);
    expect(res.status).toBe(400);
    expect(svc.createComment).not.toHaveBeenCalled();
  });

  it(`allows ${COMMENTS_PER_MINUTE} a minute`, async () => {
    svc.eval.mockResolvedValue([-1, 30_000]);
    const res = await request(app).post(`/posts/${postId}/comments`).set(auth).send({ body: 'hi' });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
    expect(svc.eval.mock.calls[0]?.[2]).toBe(`ratelimit:comments:${alex.id}`);
  });
});

describe('GET /me/bookmarks', () => {
  it('lists your saved posts', async () => {
    const res = await request(app).get('/me/bookmarks?cursor=xyz').set(auth);
    expect(res.status).toBe(200);
    expect(svc.listBookmarks).toHaveBeenCalledWith(alex.id, { cursor: 'xyz' });
  });

  it('needs a profile', async () => {
    svc.findProfileByFirebaseUid.mockResolvedValue(null);
    const res = await request(app).get('/me/bookmarks').set(auth);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PROFILE_REQUIRED');
  });
});
