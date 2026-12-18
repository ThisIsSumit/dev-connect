import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { signCloudinaryParams } from '../src/lib/cloudinary.js';

const svc = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  findProfileByFirebaseUid: vi.fn(),
  eval: vi.fn(),
}));
vi.mock('../src/lib/firebase.js', () => ({ verifyIdToken: svc.verifyIdToken }));
vi.mock('../src/services/users.service.js', () => ({
  findProfileByFirebaseUid: svc.findProfileByFirebaseUid,
}));
vi.mock('../src/lib/redis.js', () => ({ redis: { eval: svc.eval } }));

const { createApp } = await import('../src/app.js');
const { createPostImageUpload, deletePostImage } =
  await import('../src/services/post-images.service.js');

const config = { cloudName: 'demo-cloud', apiKey: '123456', apiSecret: 'shh' };
const alex = { id: '7a1c0f0e-0000-4000-8000-000000000001', handle: 'alexchen' };
const auth = { Authorization: 'Bearer good' };
const fetchMock = vi.fn();

beforeEach(() => {
  for (const fn of Object.values(svc)) fn.mockReset();
  svc.verifyIdToken.mockImplementation(async (token: string) => {
    if (token === 'good') return { uid: 'fb-alex' };
    throw Object.assign(new Error('bad'), { code: 'auth/argument-error' });
  });
  svc.findProfileByFirebaseUid.mockResolvedValue(alex);
  svc.eval.mockResolvedValue([1, 60_000]);
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('signCloudinaryParams', () => {
  it('matches Cloudinary’s documented example', () => {
    expect(
      signCloudinaryParams(
        {
          timestamp: 1315060510,
          public_id: 'sample_image',
          eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop',
        },
        'abcd',
      ),
    ).toBe('bfd09f95f331f558cbd1320e67aa8d488770583e');
  });
});

describe('createPostImageUpload', () => {
  it('signs an upload into the user’s own folder under a random name', () => {
    const upload = createPostImageUpload('fb-alex', config);
    expect(upload.uploadUrl).toBe('https://api.cloudinary.com/v1_1/demo-cloud/image/upload');
    expect(upload.name).toMatch(/^[a-f0-9]{24}$/);
    const { signature, api_key, ...signed } = upload.fields;
    expect(api_key).toBe('123456');
    expect(signed).toEqual({
      public_id: `posts/fb-alex/${upload.name}`,
      allowed_formats: 'jpg,png,webp',
      timestamp: expect.stringMatching(/^\d{10}$/),
    });
    expect(signature).toBe(signCloudinaryParams(signed, 'shh'));
    expect(createPostImageUpload('fb-alex', config).name).not.toBe(upload.name);
  });

  it('answers 503 IMAGES_NOT_CONFIGURED without an account', () => {
    expect(() => createPostImageUpload('fb-alex', null)).toThrow(
      expect.objectContaining({ status: 503, code: 'IMAGES_NOT_CONFIGURED' }),
    );
  });
});

describe('deletePostImage', () => {
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  it('destroys the image with a signed request', async () => {
    fetchMock.mockResolvedValue(reply(200, { result: 'ok' }));
    await deletePostImage('fb-alex', 'abc', config);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.cloudinary.com/v1_1/demo-cloud/image/destroy');
    const body = Object.fromEntries(init.body as URLSearchParams);
    const { signature, api_key, ...signed } = body;
    expect(signed).toMatchObject({ public_id: 'posts/fb-alex/abc', invalidate: 'true' });
    expect(api_key).toBe('123456');
    expect(signature).toBe(signCloudinaryParams(signed, 'shh'));
  });

  it('treats an image that is already gone as deleted', async () => {
    fetchMock.mockResolvedValue(reply(200, { result: 'not found' }));
    await expect(deletePostImage('fb-alex', 'abc', config)).resolves.toBeUndefined();
  });

  it('answers 502 IMAGES_UNAVAILABLE when Cloudinary fails', async () => {
    fetchMock.mockResolvedValueOnce(reply(401, { error: { message: 'Invalid Signature' } }));
    await expect(deletePostImage('fb-alex', 'abc', config)).rejects.toMatchObject({
      status: 502,
      code: 'IMAGES_UNAVAILABLE',
    });
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(deletePostImage('fb-alex', 'abc', config)).rejects.toMatchObject({
      code: 'IMAGES_UNAVAILABLE',
    });
  });
});

describe('/uploads/post-images', () => {
  const app = createApp();

  it('needs a signed-in profile', async () => {
    expect((await request(app).post('/uploads/post-images')).status).toBe(401);
    expect((await request(app).delete(`/uploads/post-images/${'a'.repeat(24)}`)).status).toBe(401);
    svc.findProfileByFirebaseUid.mockResolvedValue(null);
    const res = await request(app).post('/uploads/post-images').set(auth);
    expect(res.body.error.code).toBe('PROFILE_REQUIRED');
  });

  it('answers 503 IMAGES_NOT_CONFIGURED while the CLOUDINARY_* keys are unset', async () => {
    const res = await request(app).post('/uploads/post-images').set(auth);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('IMAGES_NOT_CONFIGURED');
  });

  it('refuses names the API never hands out before calling Cloudinary', async () => {
    for (const name of ['..%2Ffb-mara%2Fx', 'ABC', 'a'.repeat(25)]) {
      const res = await request(app).delete(`/uploads/post-images/${name}`).set(auth);
      expect(res.status).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('is rate limited', async () => {
    svc.eval.mockResolvedValue([-1, 30_000]);
    const res = await request(app).post('/uploads/post-images').set(auth);
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });
});
