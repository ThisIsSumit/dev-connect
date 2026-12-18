import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { badRequest, notFound } from '../src/lib/errors.js';

const svc = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  findProfileByFirebaseUid: vi.fn(),
  getUserByHandle: vi.fn(),
  setFollow: vi.fn(),
  listFollows: vi.fn(),
  eval: vi.fn(),
}));
vi.mock('../src/lib/firebase.js', () => ({ verifyIdToken: svc.verifyIdToken }));
vi.mock('../src/services/users.service.js', () => ({
  findProfileByFirebaseUid: svc.findProfileByFirebaseUid,
  getUserByHandle: svc.getUserByHandle,
}));
vi.mock('../src/services/follows.service.js', () => ({
  FOLLOW_LISTS: ['followers', 'following'],
  FOLLOWS_PAGE_SIZE: 20,
  setFollow: svc.setFollow,
  listFollows: svc.listFollows,
}));
vi.mock('../src/lib/redis.js', () => ({ redis: { eval: svc.eval } }));

const { createApp } = await import('../src/app.js');

const app = createApp();
const alex = { id: '7a1c0f0e-0000-4000-8000-000000000001', handle: 'alexchen' };
const mara = { id: '7a1c0f0e-0000-4000-8000-000000000002', handle: 'mara' };
const auth = { Authorization: 'Bearer good' };

beforeEach(() => {
  for (const fn of Object.values(svc)) fn.mockReset();
  svc.verifyIdToken.mockImplementation(async (token: string) => {
    if (token === 'good') return { uid: 'fb-alex' };
    throw Object.assign(new Error('bad'), { code: 'auth/argument-error' });
  });
  svc.findProfileByFirebaseUid.mockResolvedValue(alex);
  svc.getUserByHandle.mockImplementation(async (h: string) => (h === 'mara' ? mara : null));
  // Rate limits: always room left, unless a test says otherwise.
  svc.eval.mockResolvedValue([1, 60_000]);
  svc.setFollow.mockImplementation(async (_me, _id, following: boolean) => ({
    following,
    followers: following ? 1 : 0,
  }));
  svc.listFollows.mockResolvedValue({ items: [], nextCursor: null });
});

describe('POST and DELETE /users/:id/follow', () => {
  it('follow and unfollow as the signed-in user', async () => {
    const on = await request(app).post(`/users/${mara.id}/follow`).set(auth);
    expect(on.status).toBe(200);
    expect(on.body).toEqual({ following: true, followers: 1 });
    expect(svc.setFollow).toHaveBeenLastCalledWith(alex.id, mara.id, true);

    const off = await request(app).delete(`/users/${mara.id}/follow`).set(auth);
    expect(off.status).toBe(200);
    expect(off.body).toEqual({ following: false, followers: 0 });
    expect(svc.setFollow).toHaveBeenLastCalledWith(alex.id, mara.id, false);
  });

  it('need a signed-in user with a profile', async () => {
    expect((await request(app).post(`/users/${mara.id}/follow`)).status).toBe(401);
    svc.findProfileByFirebaseUid.mockResolvedValue(null);
    const res = await request(app).post(`/users/${mara.id}/follow`).set(auth);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PROFILE_REQUIRED');
    expect(svc.setFollow).not.toHaveBeenCalled();
  });

  it('refuse a handle where an id belongs', async () => {
    const res = await request(app).post('/users/mara/follow').set(auth);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it.each([
    [400, 'CANNOT_FOLLOW_SELF', badRequest("You can't follow yourself", 'CANNOT_FOLLOW_SELF')],
    [404, 'USER_NOT_FOUND', notFound('gone', 'USER_NOT_FOUND')],
  ])('pass on %i %s', async (status, code, error) => {
    svc.setFollow.mockRejectedValue(error);
    const res = await request(app).post(`/users/${mara.id}/follow`).set(auth);
    expect(res.status).toBe(status);
    expect(res.body.error.code).toBe(code);
  });

  it('are rate limited', async () => {
    svc.eval.mockResolvedValue([-1, 5_000]);
    const res = await request(app).delete(`/users/${mara.id}/follow`).set(auth);
    expect(res.status).toBe(429);
    expect(svc.setFollow).not.toHaveBeenCalled();
  });
});

describe.each(['followers', 'following'] as const)('GET /users/:handle/%s', (list) => {
  it('is public, and passes the cursor and limit on', async () => {
    const res = await request(app).get(`/users/@Mara/${list}?cursor=abc&limit=5`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], nextCursor: null });
    expect(svc.listFollows).toHaveBeenCalledWith(list, mara.id, {
      viewerId: undefined,
      cursor: 'abc',
      limit: 5,
    });
  });

  it('knows the viewer when signed in, and defaults to 20', async () => {
    await request(app).get(`/users/mara/${list}`).set(auth);
    expect(svc.listFollows).toHaveBeenCalledWith(list, mara.id, { viewerId: alex.id, limit: 20 });
  });

  it('404s for an unknown handle', async () => {
    const res = await request(app).get(`/users/nobody/${list}`);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('USER_NOT_FOUND');
  });

  it('refuses a silly limit', async () => {
    expect((await request(app).get(`/users/mara/${list}?limit=500`)).status).toBe(400);
  });
});
