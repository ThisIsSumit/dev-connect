import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../src/app.js';
import { conflict } from '../src/lib/errors.js';
import { handleSchema } from '../src/lib/handles.js';

const svc = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  findProfileByFirebaseUid: vi.fn(),
  createProfile: vi.fn(),
  getUserById: vi.fn(),
  getUserByHandle: vi.fn(),
  getUidByUserId: vi.fn(),
  getUsersByUids: vi.fn(),
  updateProfile: vi.fn(),
  checkHandle: vi.fn(),
  suggestDevelopers: vi.fn(),
}));
vi.mock('../src/lib/firebase.js', () => ({ verifyIdToken: svc.verifyIdToken }));
vi.mock('../src/services/users.service.js', () => ({
  findProfileByFirebaseUid: svc.findProfileByFirebaseUid,
  createProfile: svc.createProfile,
  getUserById: svc.getUserById,
  getUserByHandle: svc.getUserByHandle,
  getUidByUserId: svc.getUidByUserId,
  getUsersByUids: svc.getUsersByUids,
  updateProfile: svc.updateProfile,
  checkHandle: svc.checkHandle,
  suggestDevelopers: svc.suggestDevelopers,
  deleteProfile: vi.fn(),
}));

const app = createApp();
const alex = { id: '7a1c0f0e-0000-4000-8000-000000000001', handle: 'alexchen' };
const user = (handle: string) => ({
  id: 'u1',
  name: 'Some One',
  handle,
  headline: '',
  openToWork: false,
  skills: ['Go', 'Rust', 'Docker'],
  stats: { followers: 0, following: 0, posts: 0 },
  joinedAt: '2026-01-01T00:00:00.000Z',
});
/** A signed-in account: with Alex's profile (`'good'`) or none yet (`'new'`). */
const auth = (token: 'good' | 'new') => ({ Authorization: `Bearer ${token}` });

beforeEach(() => {
  for (const fn of Object.values(svc)) fn.mockReset();
  svc.verifyIdToken.mockImplementation(async (token: string) => {
    if (token === 'good') return { uid: 'fb-alex', email: 'alex@example.com' };
    if (token === 'new') return { uid: 'fb-new', email: 'new@example.com' };
    throw Object.assign(new Error('bad'), { code: 'auth/argument-error' });
  });
  svc.findProfileByFirebaseUid.mockImplementation(async (uid: string) =>
    uid === 'fb-alex' ? alex : null,
  );
});

describe('handleSchema', () => {
  it.each([
    ['@Ada_Dev', 'ada_dev'],
    ['  priya.codes ', 'priya.codes'],
    ['k8s', 'k8s'],
  ])('accepts %j as %j', (input, output) => {
    expect(handleSchema.parse(input)).toBe(output);
  });

  it.each(['ab', 'a'.repeat(31), '_ada', '.ada', 'ada.', 'a..b', 'ada-dev', 'ada dev', 'adá'])(
    'rejects %j',
    (input) => {
      expect(handleSchema.safeParse(input).success).toBe(false);
    },
  );
});

describe('POST /users/me', () => {
  const body = {
    handle: '@NewDev',
    name: '  New Dev ',
    skills: ['Go', ' Rust', 'go', 'Docker'],
    openToWork: true,
    follow: ['mara', 'LeaKim'],
  };

  it('401 without a token', async () => {
    const res = await request(app).post('/users/me').send(body);
    expect(res.status).toBe(401);
  });

  it('201 with the new profile, from a normalised body', async () => {
    svc.createProfile.mockResolvedValue(user('newdev'));
    const res = await request(app).post('/users/me').set(auth('new')).send(body);
    expect(res.status).toBe(201);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.handle).toBe('newdev');
    expect(svc.createProfile).toHaveBeenCalledWith('fb-new', {
      handle: 'newdev',
      name: 'New Dev',
      headline: '',
      skills: ['Go', 'Rust', 'Docker'],
      openToWork: true,
      follow: ['mara', 'leakim'],
    });
  });

  it('defaults openToWork, headline and follow', async () => {
    svc.createProfile.mockResolvedValue(user('newdev'));
    await request(app)
      .post('/users/me')
      .set(auth('new'))
      .send({ handle: 'newdev', name: 'N', skills: ['a', 'b', 'c'] });
    expect(svc.createProfile).toHaveBeenCalledWith(
      'fb-new',
      expect.objectContaining({ headline: '', openToWork: false, follow: [] }),
    );
  });

  it('400 when fewer than 3 different skills are left', async () => {
    const res = await request(app)
      .post('/users/me')
      .set(auth('new'))
      .send({ ...body, skills: ['Go', 'go', 'GO', 'Rust'] });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/at least 3 skills/);
    expect(svc.createProfile).not.toHaveBeenCalled();
  });

  it('400 for a malformed handle', async () => {
    const res = await request(app)
      .post('/users/me')
      .set(auth('new'))
      .send({ ...body, handle: 'no spaces' });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/^body\.handle/);
  });

  it('409 PROFILE_EXISTS when the account already has one', async () => {
    const res = await request(app).post('/users/me').set(auth('good')).send(body);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PROFILE_EXISTS');
    expect(svc.createProfile).not.toHaveBeenCalled();
  });

  it('passes on the service conflict when the handle was just taken', async () => {
    svc.createProfile.mockRejectedValue(conflict('That handle is taken.', 'HANDLE_TAKEN'));
    const res = await request(app).post('/users/me').set(auth('new')).send(body);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('HANDLE_TAKEN');
  });
});

describe('GET /users/me', () => {
  it('403 PROFILE_REQUIRED before onboarding', async () => {
    const res = await request(app).get('/users/me').set(auth('new'));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PROFILE_REQUIRED');
  });

  it('returns the profile as its owner sees it', async () => {
    svc.getUserById.mockResolvedValue(user('alexchen'));
    const res = await request(app).get('/users/me').set(auth('good'));
    expect(res.status).toBe(200);
    expect(res.body.handle).toBe('alexchen');
    expect(svc.getUserById).toHaveBeenCalledWith(alex.id, alex.id);
  });
});

describe('PATCH /users/me', () => {
  it('400 for an empty body', async () => {
    const res = await request(app).patch('/users/me').set(auth('good')).send({});
    expect(res.status).toBe(400);
  });

  it('400 for a field that cannot be changed', async () => {
    const res = await request(app).patch('/users/me').set(auth('good')).send({ id: 'x' });
    expect(res.status).toBe(400);
  });

  it('sends only the fields given, with empty text cleared to null', async () => {
    svc.updateProfile.mockResolvedValue(user('alexchen'));
    const res = await request(app)
      .patch('/users/me')
      .set(auth('good'))
      .send({ bio: '  ', openToWork: true });
    expect(res.status).toBe(200);
    expect(svc.updateProfile).toHaveBeenCalledWith(alex, { bio: null, openToWork: true });
  });

  it('403 PROFILE_REQUIRED before onboarding', async () => {
    const res = await request(app).patch('/users/me').set(auth('new')).send({ name: 'X' });
    expect(res.status).toBe(403);
  });
});

describe('GET /users/:handle', () => {
  it('works signed out, without a viewer', async () => {
    svc.getUserByHandle.mockResolvedValue(user('mara'));
    const res = await request(app).get('/users/@Mara');
    expect(res.status).toBe(200);
    expect(svc.getUserByHandle).toHaveBeenCalledWith('mara', undefined);
  });

  it('passes the signed-in viewer for isFollowing', async () => {
    svc.getUserByHandle.mockResolvedValue(user('mara'));
    await request(app).get('/users/mara').set(auth('good'));
    expect(svc.getUserByHandle).toHaveBeenCalledWith('mara', alex.id);
  });

  it('gives the uid, for chat, to signed-in viewers only', async () => {
    svc.getUserByHandle.mockResolvedValue(user('mara'));
    svc.getUidByUserId.mockResolvedValue('maraUid');
    const signedIn = await request(app).get('/users/mara').set(auth('good'));
    expect(signedIn.body).toEqual({ ...user('mara'), uid: 'maraUid' });
    const signedOut = await request(app).get('/users/mara');
    expect(signedOut.body).toEqual(user('mara'));
  });

  it('404 USER_NOT_FOUND', async () => {
    svc.getUserByHandle.mockResolvedValue(null);
    const res = await request(app).get('/users/nobody');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('USER_NOT_FOUND');
  });
});

describe('GET /users/by-uid', () => {
  it('401 without a token', async () => {
    const res = await request(app).get('/users/by-uid?uids=maraUid');
    expect(res.status).toBe(401);
  });

  it('looks up each uid once', async () => {
    svc.getUsersByUids.mockResolvedValue([{ ...user('mara'), uid: 'maraUid' }]);
    const res = await request(app)
      .get('/users/by-uid?uids=maraUid,gone,,maraUid')
      .set(auth('good'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual([{ ...user('mara'), uid: 'maraUid' }]);
    expect(svc.getUsersByUids).toHaveBeenCalledWith(['maraUid', 'gone'], alex.id);
  });

  it.each([
    '',
    '?uids=',
    '?uids=,',
    `?uids=${Array.from({ length: 51 }, (_, i) => `u${i}`).join()}`,
  ])('400 for %j', async (query) => {
    const res = await request(app).get(`/users/by-uid${query}`).set(auth('good'));
    expect(res.status).toBe(400);
    expect(svc.getUsersByUids).not.toHaveBeenCalled();
  });
});

describe('GET /handles/:handle/available', () => {
  it('401 without a token', async () => {
    const res = await request(app).get('/handles/newdev/available');
    expect(res.status).toBe(401);
  });

  it('checks the lowercased handle', async () => {
    svc.checkHandle.mockResolvedValue({ handle: 'newdev', available: true, reason: null });
    const res = await request(app).get('/handles/NewDev/available').set(auth('new'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ handle: 'newdev', available: true, reason: null });
    expect(svc.checkHandle).toHaveBeenCalledWith('newdev');
  });

  it('400 for a handle that breaks the rules', async () => {
    const res = await request(app).get('/handles/a/available').set(auth('new'));
    expect(res.status).toBe(400);
    expect(svc.checkHandle).not.toHaveBeenCalled();
  });

  it('reports your own handle as available', async () => {
    const res = await request(app).get('/handles/alexchen/available').set(auth('good'));
    expect(res.body).toEqual({ handle: 'alexchen', available: true, reason: null });
    expect(svc.checkHandle).not.toHaveBeenCalled();
  });
});

describe('GET /onboarding/suggestions', () => {
  it('splits the skills and asks for 5', async () => {
    svc.suggestDevelopers.mockResolvedValue([]);
    const res = await request(app)
      .get('/onboarding/suggestions')
      .query({ skills: 'TypeScript, React Native,,Go' })
      .set(auth('new'));
    expect(res.status).toBe(200);
    expect(svc.suggestDevelopers).toHaveBeenCalledWith(['TypeScript', 'React Native', 'Go'], {
      excludeUserId: undefined,
      limit: 5,
    });
  });

  it('leaves out the viewer once they have a profile', async () => {
    svc.suggestDevelopers.mockResolvedValue([]);
    await request(app).get('/onboarding/suggestions').set(auth('good'));
    expect(svc.suggestDevelopers).toHaveBeenCalledWith([], { excludeUserId: alex.id, limit: 5 });
  });
});
