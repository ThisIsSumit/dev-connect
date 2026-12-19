import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { signCloudinaryParams } from '../src/lib/cloudinary.js';
import type * as EnvModule from '../src/lib/env.js';
import { publicIdOf } from '../src/lib/image-urls.js';

const svc = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  findProfileByFirebaseUid: vi.fn(),
  updateProfile: vi.fn(),
  eval: vi.fn(),
}));
vi.mock('../src/lib/firebase.js', () => ({ verifyIdToken: svc.verifyIdToken }));
vi.mock('../src/services/users.service.js', () => ({
  findProfileByFirebaseUid: svc.findProfileByFirebaseUid,
  updateProfile: svc.updateProfile,
}));
vi.mock('../src/lib/redis.js', () => ({ redis: { eval: svc.eval } }));
// The test setup blanks the CLOUDINARY_* keys; these tests need an account.
vi.mock('../src/lib/env.js', async (original) => {
  const actual = await original<typeof EnvModule>();
  return {
    ...actual,
    env: {
      ...actual.env,
      CLOUDINARY_CLOUD_NAME: 'demo-cloud',
      CLOUDINARY_API_KEY: '123456',
      CLOUDINARY_API_SECRET: 'shh',
    },
  };
});

const { createApp } = await import('../src/app.js');
const { removeProfileImages } = await import('../src/services/profile-images.service.js');

const app = createApp();
const alex = { id: '7a1c0f0e-0000-4000-8000-000000000001', handle: 'alexchen' };
const auth = { Authorization: 'Bearer good' };
const name = '0123456789abcdef01234567';
const url = (path: string) => `https://res.cloudinary.com/demo-cloud/image/upload/v1/${path}`;
const avatarUrl = url(`avatars/fb-alex/${name}.jpg`);
const coverUrl = url(`covers/fb-alex/${name}.jpg`);
const fetchMock = vi.fn();

beforeEach(() => {
  for (const fn of Object.values(svc)) fn.mockReset();
  svc.verifyIdToken.mockResolvedValue({ uid: 'fb-alex' });
  svc.findProfileByFirebaseUid.mockResolvedValue(alex);
  svc.updateProfile.mockResolvedValue({ id: alex.id });
  svc.eval.mockResolvedValue([1, 60_000]);
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('POST /uploads/profile-images', () => {
  const post = (body: object) => request(app).post('/uploads/profile-images').set(auth).send(body);

  it.each([
    ['avatar', 'avatars/fb-alex/', 'c_fill,h_400,w_400'],
    ['cover', 'covers/fb-alex/', 'c_limit,h_1500,w_1500'],
  ])('signs a size-limited %s upload into the user’s own folder', async (kind, folder, size) => {
    const res = await post({ kind });
    expect(res.status).toBe(201);
    const { signature, api_key, ...signed } = res.body.fields;
    expect(api_key).toBe('123456');
    expect(signed).toEqual({
      public_id: folder + res.body.name,
      allowed_formats: 'jpg,png,webp',
      transformation: size,
      timestamp: expect.stringMatching(/^\d{10}$/),
    });
    expect(signature).toBe(signCloudinaryParams(signed, 'shh'));
  });

  it('needs a signed-in profile, a known kind and to be within the rate limit', async () => {
    const anonymous = await request(app).post('/uploads/profile-images').send({ kind: 'avatar' });
    expect(anonymous.status).toBe(401);
    expect((await post({ kind: 'banner' })).status).toBe(400);
    expect((await post({})).status).toBe(400);
    svc.eval.mockResolvedValue([-1, 30_000]);
    expect((await post({ kind: 'avatar' })).status).toBe(429);
  });
});

describe('PATCH /users/me with images', () => {
  const patch = (body: object) => request(app).patch('/users/me').set(auth).send(body);

  it('saves the user’s own uploads', async () => {
    expect((await patch({ avatarUrl, coverUrl })).status).toBe(200);
    expect(svc.updateProfile).toHaveBeenCalledWith(alex, { avatarUrl, coverUrl });
  });

  it('refuses an empty URL', async () => {
    expect((await patch({ avatarUrl: '' })).status).toBe(400);
    expect(svc.updateProfile).not.toHaveBeenCalled();
  });

  it('removes an image with null', async () => {
    expect((await patch({ coverUrl: null })).status).toBe(200);
    expect(svc.updateProfile).toHaveBeenCalledWith(alex, { coverUrl: null });
  });

  it.each([
    ['someone else’s photo', { avatarUrl: url(`avatars/fb-mara/${name}.jpg`) }],
    ['a cover as the photo', { avatarUrl: coverUrl }],
    ['a post image as the cover', { coverUrl: url(`posts/fb-alex/${name}.jpg`) }],
    ['another site', { avatarUrl: 'https://evil.example/a.jpg' }],
    ['something that isn’t a URL', { avatarUrl: 'x' }],
  ])('refuses %s', async (_label, body) => {
    const res = await patch(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('IMAGE_URL_INVALID');
    expect(svc.updateProfile).not.toHaveBeenCalled();
  });
});

describe('removeProfileImages', () => {
  it('deletes our own images and skips empty or foreign URLs', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ result: 'ok' })));
    await removeProfileImages([avatarUrl, null, undefined, 'https://evil.example/a.jpg']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [endpoint, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(endpoint).toBe('https://api.cloudinary.com/v1_1/demo-cloud/image/destroy');
    expect((init.body as URLSearchParams).get('public_id')).toBe(`avatars/fb-alex/${name}`);
  });

  it('never fails the save when Cloudinary is down', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(removeProfileImages([avatarUrl, coverUrl])).resolves.toBeUndefined();
  });

  it('reads the public ID from a URL of our account only', () => {
    expect(publicIdOf(avatarUrl, 'demo-cloud')).toBe(`avatars/fb-alex/${name}`);
    expect(publicIdOf(avatarUrl, 'other-cloud')).toBeNull();
    expect(publicIdOf('nope', 'demo-cloud')).toBeNull();
  });
});
