import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// env.ts reads these when the app is first imported.
vi.hoisted(() => {
  process.env['GITHUB_CLIENT_ID'] = 'test-client-id';
  process.env['GITHUB_CLIENT_SECRET'] = 'test-client-secret';
});

import { createApp } from '../src/app.js';

const app = createApp();
const fetchMock = vi.fn<typeof fetch>();

const VERIFIER = 'a'.repeat(43);
const validBody = {
  code: 'gh-code-123',
  codeVerifier: VERIFIER,
  redirectUri: 'devconnect://oauth/github',
};

function githubAnswers(body: unknown, status = 200) {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
}

describe('POST /auth/github/token', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('exchanges the code with the client secret and PKCE verifier', async () => {
    githubAnswers({ access_token: 'gho_token', token_type: 'bearer', scope: 'read:user' });

    const res = await request(app).post('/auth/github/token').send(validBody);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ accessToken: 'gho_token' });
    expect(res.headers['cache-control']).toBe('no-store');

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://github.com/login/oauth/access_token');
    expect(JSON.parse(String(init?.body))).toEqual({
      client_id: 'test-client-id',
      client_secret: 'test-client-secret',
      code: 'gh-code-123',
      code_verifier: VERIFIER,
      redirect_uri: 'devconnect://oauth/github',
    });
  });

  it('accepts web redirect URIs too', async () => {
    githubAnswers({ access_token: 'gho_token' });
    const res = await request(app)
      .post('/auth/github/token')
      .send({ ...validBody, redirectUri: 'http://localhost:8081/oauth/github' });
    expect(res.status).toBe(200);
  });

  it('answers 400 GITHUB_CODE_INVALID for an expired or reused code', async () => {
    githubAnswers({ error: 'bad_verification_code', error_description: 'The code is incorrect' });
    const res = await request(app).post('/auth/github/token').send(validBody);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('GITHUB_CODE_INVALID');
  });

  it('answers 400 GITHUB_REDIRECT_MISMATCH when the callback URL differs', async () => {
    githubAnswers({ error: 'redirect_uri_mismatch' });
    const res = await request(app).post('/auth/github/token').send(validBody);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('GITHUB_REDIRECT_MISMATCH');
  });

  it('answers 502 for other GitHub errors without leaking them', async () => {
    githubAnswers({ error: 'incorrect_client_credentials' });
    const res = await request(app).post('/auth/github/token').send(validBody);
    expect(res.status).toBe(502);
    expect(res.body).toEqual({
      error: { code: 'GITHUB_EXCHANGE_FAILED', message: 'GitHub sign-in failed. Try again.' },
    });
  });

  it('answers 502 GITHUB_UNAVAILABLE when GitHub cannot be reached', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    const res = await request(app).post('/auth/github/token').send(validBody);
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('GITHUB_UNAVAILABLE');
  });

  it.each([
    ['a missing code', { ...validBody, code: '' }],
    ['a short verifier', { ...validBody, codeVerifier: 'short' }],
    ['a verifier with bad characters', { ...validBody, codeVerifier: `${'a'.repeat(42)}!` }],
    ['a redirect that is not a URL', { ...validBody, redirectUri: 'not a url' }],
  ])('rejects %s with 400 before calling GitHub', async (_label, body) => {
    const res = await request(app).post('/auth/github/token').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('POST /auth/github/token without GitHub config', () => {
  it('answers 503 GITHUB_NOT_CONFIGURED', async () => {
    vi.resetModules();
    const saved = {
      id: process.env['GITHUB_CLIENT_ID'],
      secret: process.env['GITHUB_CLIENT_SECRET'],
    };
    // Empty, not deleted: dotenv would refill deleted keys from a local server/.env.
    process.env['GITHUB_CLIENT_ID'] = '';
    process.env['GITHUB_CLIENT_SECRET'] = '';
    const noNetwork = vi.fn<typeof fetch>().mockRejectedValue(new Error('no network in tests'));
    vi.stubGlobal('fetch', noNetwork);
    try {
      const { createApp: createFreshApp } = await import('../src/app.js');
      const res = await request(createFreshApp()).post('/auth/github/token').send(validBody);
      expect(res.status).toBe(503);
      expect(res.body.error.code).toBe('GITHUB_NOT_CONFIGURED');
      expect(noNetwork).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      process.env['GITHUB_CLIENT_ID'] = saved.id;
      process.env['GITHUB_CLIENT_SECRET'] = saved.secret;
    }
  });
});
