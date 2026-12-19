import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../src/app.js';
import { badRequest } from '../src/lib/errors.js';

const svc = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  findProfileByFirebaseUid: vi.fn(),
  getUserByHandle: vi.fn(),
  deleteProfile: vi.fn(),
  listPostsByAuthor: vi.fn(),
  listProjects: vi.fn(),
  getContributions: vi.fn(),
  getNotificationSettings: vi.fn(),
  updateNotificationSettings: vi.fn(),
}));
vi.mock('../src/lib/firebase.js', () => ({ verifyIdToken: svc.verifyIdToken }));
vi.mock('../src/services/users.service.js', () => ({
  findProfileByFirebaseUid: svc.findProfileByFirebaseUid,
  getUserByHandle: svc.getUserByHandle,
  deleteProfile: svc.deleteProfile,
}));
vi.mock('../src/services/posts.service.js', () => ({ listPostsByAuthor: svc.listPostsByAuthor }));
vi.mock('../src/services/projects.service.js', () => ({ listProjects: svc.listProjects }));
vi.mock('../src/services/activity.service.js', () => ({ getContributions: svc.getContributions }));
vi.mock('../src/services/settings.service.js', () => ({
  NOTIFICATION_KINDS: ['likes', 'comments', 'mentions', 'reposts', 'follows', 'jobs', 'messages'],
  MUTED_CHATS_MAX: 500,
  getNotificationSettings: svc.getNotificationSettings,
  updateNotificationSettings: svc.updateNotificationSettings,
}));

const app = createApp();
const alex = { id: '7a1c0f0e-0000-4000-8000-000000000001', handle: 'alexchen' };
const mara = { id: 'u-mara', handle: 'mara', name: 'Mara' };
const auth = { Authorization: 'Bearer good' };
const allOn = {
  likes: true,
  comments: true,
  mentions: true,
  reposts: true,
  follows: true,
  jobs: true,
  messages: true,
};

beforeEach(() => {
  for (const fn of Object.values(svc)) fn.mockReset();
  svc.verifyIdToken.mockImplementation(async (token: string) => {
    if (token === 'good') return { uid: 'fb-alex' };
    throw Object.assign(new Error('bad'), { code: 'auth/argument-error' });
  });
  svc.findProfileByFirebaseUid.mockResolvedValue(alex);
  svc.getUserByHandle.mockImplementation(async (handle: string) =>
    handle === 'mara' ? mara : null,
  );
});

describe('GET /users/:handle/posts', () => {
  it('pages one user’s posts for an anonymous reader', async () => {
    svc.listPostsByAuthor.mockResolvedValue({ items: [], nextCursor: null });
    const res = await request(app).get('/users/@Mara/posts?cursor=abc&limit=5');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], nextCursor: null });
    expect(svc.listPostsByAuthor).toHaveBeenCalledWith(mara, {
      viewerId: undefined,
      cursor: 'abc',
      limit: 5,
    });
  });

  it('passes the viewer and the default page size', async () => {
    svc.listPostsByAuthor.mockResolvedValue({ items: [], nextCursor: null });
    await request(app).get('/users/mara/posts').set(auth);
    expect(svc.getUserByHandle).toHaveBeenCalledWith('mara', alex.id);
    expect(svc.listPostsByAuthor).toHaveBeenCalledWith(mara, {
      viewerId: alex.id,
      cursor: undefined,
      limit: 20,
    });
  });

  it('rejects a bad limit and passes INVALID_CURSOR through', async () => {
    expect((await request(app).get('/users/mara/posts?limit=500')).status).toBe(400);
    svc.listPostsByAuthor.mockRejectedValue(badRequest('bad cursor', 'INVALID_CURSOR'));
    const res = await request(app).get('/users/mara/posts?cursor=zzz');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_CURSOR');
  });

  it('404s for an unknown handle', async () => {
    const res = await request(app).get('/users/nobody/posts');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('USER_NOT_FOUND');
    expect(svc.listPostsByAuthor).not.toHaveBeenCalled();
  });
});

describe('GET /users/:handle/repos', () => {
  it('lists their projects', async () => {
    svc.listProjects.mockResolvedValue([{ owner: 'mara', name: 'ferro-http', stars: 1 }]);
    const res = await request(app).get('/users/mara/repos');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([{ owner: 'mara', name: 'ferro-http', stars: 1 }]);
    expect(svc.listProjects).toHaveBeenCalledWith(mara);
  });
});

describe('GET /users/:handle/activity', () => {
  it('counts days in UTC by default', async () => {
    svc.getContributions.mockResolvedValue({ total: 0 });
    const res = await request(app).get('/users/mara/activity');
    expect(res.status).toBe(200);
    expect(svc.getContributions).toHaveBeenCalledWith(mara.id, 'UTC');
  });

  it('takes an IANA time zone and refuses anything else', async () => {
    svc.getContributions.mockResolvedValue({ total: 0 });
    await request(app).get('/users/mara/activity?tz=Asia%2FKolkata');
    expect(svc.getContributions).toHaveBeenCalledWith(mara.id, 'Asia/Kolkata');
    const res = await request(app).get('/users/mara/activity?tz=Mars%2FOlympus');
    expect(res.status).toBe(400);
  });

  it('404s for an unknown handle', async () => {
    expect((await request(app).get('/users/nobody/activity')).status).toBe(404);
  });
});

describe('notification settings', () => {
  it('needs a signed-in profile', async () => {
    expect((await request(app).get('/users/me/settings')).status).toBe(401);
    svc.findProfileByFirebaseUid.mockResolvedValue(null);
    const res = await request(app).get('/users/me/settings').set(auth);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PROFILE_REQUIRED');
  });

  it('returns them', async () => {
    svc.getNotificationSettings.mockResolvedValue(allOn);
    const res = await request(app).get('/users/me/settings').set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(allOn);
    expect(svc.getNotificationSettings).toHaveBeenCalledWith(alex.id);
  });

  it('changes only what is sent', async () => {
    svc.updateNotificationSettings.mockResolvedValue({ ...allOn, likes: false });
    const res = await request(app).patch('/users/me/settings').set(auth).send({ likes: false });
    expect(res.status).toBe(200);
    expect(res.body.likes).toBe(false);
    expect(svc.updateNotificationSettings).toHaveBeenCalledWith(alex.id, { likes: false });
  });

  it.each([{}, { likes: 'no' }, { email: true }])('rejects %j', async (body) => {
    const res = await request(app).patch('/users/me/settings').set(auth).send(body);
    expect(res.status).toBe(400);
    expect(svc.updateNotificationSettings).not.toHaveBeenCalled();
  });
});

describe('DELETE /users/me', () => {
  it('deletes the signed-in profile', async () => {
    const res = await request(app).delete('/users/me').set(auth);
    expect(res.status).toBe(204);
    expect(svc.deleteProfile).toHaveBeenCalledWith(alex.id);
  });

  it('needs a profile', async () => {
    expect((await request(app).delete('/users/me')).status).toBe(401);
    expect(svc.deleteProfile).not.toHaveBeenCalled();
  });
});
