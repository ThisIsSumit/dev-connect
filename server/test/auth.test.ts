import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../src/app.js';
import { AppError } from '../src/lib/errors.js';
import { currentProfile, optionalAuth, requireAuth } from '../src/middleware/auth.js';
import { errorHandler } from '../src/middleware/error-handler.js';

const { verifyIdToken, findProfileByFirebaseUid, setGitHubId } = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  findProfileByFirebaseUid: vi.fn(),
  setGitHubId: vi.fn(),
}));
vi.mock('../src/lib/firebase.js', () => ({ verifyIdToken }));
vi.mock('../src/services/users.service.js', () => ({ findProfileByFirebaseUid, setGitHubId }));

const alex = { id: '7a1c0f0e-0000-4000-8000-000000000001', handle: 'alexchen' };
const firebaseError = (code: string) => Object.assign(new Error(code), { code });

beforeEach(() => {
  verifyIdToken.mockReset();
  findProfileByFirebaseUid.mockReset();
  setGitHubId.mockReset();
  verifyIdToken.mockImplementation(async (token: string) => {
    if (token === 'good') return { uid: 'fb-alex', email: 'alex@example.com' };
    if (token === 'expired') throw firebaseError('auth/id-token-expired');
    throw firebaseError('auth/argument-error');
  });
  findProfileByFirebaseUid.mockResolvedValue(alex);
});

const app = createApp();

describe('GET /me (requireAuth, profile optional)', () => {
  it('401 UNAUTHORIZED without a token', async () => {
    const res = await request(app).get('/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(verifyIdToken).not.toHaveBeenCalled();
  });

  it.each(['Basic abc', 'Bearer', 'Bearer a b'])('401 INVALID_TOKEN for "%s"', async (header) => {
    const res = await request(app).get('/me').set('Authorization', header);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('401 INVALID_TOKEN when Firebase rejects the token', async () => {
    const res = await request(app).get('/me').set('Authorization', 'Bearer forged');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: 'INVALID_TOKEN', message: 'Invalid ID token' } });
  });

  it('401 TOKEN_EXPIRED so the app knows to refresh', async () => {
    const res = await request(app).get('/me').set('Authorization', 'Bearer expired');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('returns the user and profile for a valid token', async () => {
    const res = await request(app).get('/me').set('Authorization', 'Bearer good');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ uid: 'fb-alex', email: 'alex@example.com', profile: alex });
    expect(findProfileByFirebaseUid).toHaveBeenCalledWith('fb-alex');
  });

  it('remembers the GitHub account in the token, once', async () => {
    const token = (ids?: unknown) => ({
      uid: 'fb-alex',
      firebase: { identities: ids ? { 'github.com': ids } : {} },
    });
    const get = () => request(app).get('/me').set('Authorization', 'Bearer good');
    verifyIdToken.mockResolvedValue(token(['583231']));
    await get();
    expect(setGitHubId.mock.calls).toEqual([[alex.id, '583231']]);

    findProfileByFirebaseUid.mockResolvedValue({ ...alex, githubId: '583231' });
    await get();
    expect(setGitHubId).toHaveBeenCalledOnce();

    // Not linked any more.
    verifyIdToken.mockResolvedValue(token());
    await get();
    expect(setGitHubId).toHaveBeenLastCalledWith(alex.id, null);
  });

  it('allows a signed-in user with no profile yet', async () => {
    findProfileByFirebaseUid.mockResolvedValue(null);
    const res = await request(app).get('/me').set('Authorization', 'Bearer good');
    expect(res.status).toBe(200);
    expect(res.body.profile).toBeNull();
  });

  it('503 AUTH_NOT_CONFIGURED when the server has no Firebase project', async () => {
    verifyIdToken.mockRejectedValue(
      new AppError(503, 'AUTH_NOT_CONFIGURED', 'Sign-in is not configured on this server'),
    );
    const res = await request(app).get('/me').set('Authorization', 'Bearer good');
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AUTH_NOT_CONFIGURED');
  });

  it('503 AUTH_UNAVAILABLE when Firebase cannot be reached', async () => {
    verifyIdToken.mockRejectedValue(firebaseError('app/network-error'));
    const res = await request(app).get('/me').set('Authorization', 'Bearer good');
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AUTH_UNAVAILABLE');
  });

  it('500 when verification fails for any other reason', async () => {
    verifyIdToken.mockRejectedValue(new Error('something unexpected'));
    const res = await request(app).get('/me').set('Authorization', 'Bearer good');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
  });
});

describe('requireAuth() with a profile required, and optionalAuth', () => {
  const testApp = express();
  testApp.get('/private', requireAuth(), (req, res) => {
    res.json({ handle: currentProfile(req).handle });
  });
  testApp.get('/public', optionalAuth, (req, res) => {
    res.json({ signedIn: Boolean(req.user) });
  });
  testApp.use(errorHandler);

  it('403 PROFILE_REQUIRED when the account has no profile', async () => {
    findProfileByFirebaseUid.mockResolvedValue(null);
    const res = await request(testApp).get('/private').set('Authorization', 'Bearer good');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PROFILE_REQUIRED');
  });

  it('passes with a profile', async () => {
    const res = await request(testApp).get('/private').set('Authorization', 'Bearer good');
    expect(res.body).toEqual({ handle: 'alexchen' });
  });

  it('optionalAuth lets anonymous requests through', async () => {
    const res = await request(testApp).get('/public');
    expect(res.body).toEqual({ signedIn: false });
  });

  it('optionalAuth sets req.user for a valid token', async () => {
    const res = await request(testApp).get('/public').set('Authorization', 'Bearer good');
    expect(res.body).toEqual({ signedIn: true });
  });

  it('optionalAuth still rejects a bad token', async () => {
    const res = await request(testApp).get('/public').set('Authorization', 'Bearer forged');
    expect(res.status).toBe(401);
  });
});
