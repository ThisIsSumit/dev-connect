import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../src/app.js';
import type { HealthReport } from '../src/services/health.service.js';

const getHealth = vi.hoisted(() => vi.fn<() => Promise<HealthReport>>());
vi.mock('../src/services/health.service.js', () => ({ getHealth }));

const app = createApp();

describe('GET /health', () => {
  beforeEach(() => getHealth.mockReset());

  it('returns 200 when every check passes', async () => {
    getHealth.mockResolvedValue({ status: 'ok', uptime: 5, checks: { db: 'ok', redis: 'ok' } });
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', uptime: 5, checks: { db: 'ok', redis: 'ok' } });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('returns 503 with the report when a dependency is down', async () => {
    getHealth.mockResolvedValue({
      status: 'degraded',
      uptime: 5,
      checks: { db: 'error', redis: 'ok' },
    });
    const res = await request(app).get('/health');
    expect(res.status).toBe(503);
    expect(res.body.checks.db).toBe('error');
  });
});

describe('errors', () => {
  it('answers unknown routes with a 404 error body', async () => {
    const res = await request(app).get('/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'No route for GET /nope' } });
  });

  it('rejects malformed JSON with 400 INVALID_JSON', async () => {
    const res = await request(app)
      .post('/health')
      .set('Content-Type', 'application/json')
      .send('{"oops":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('sets security headers and a request id', async () => {
    const res = await request(app).get('/nope').set('X-Request-Id', 'abc-123');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-request-id']).toBe('abc-123');
  });

  it('allows configured CORS origins only', async () => {
    const allowed = await request(app).get('/nope').set('Origin', 'http://localhost:8081');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:8081');
    const other = await request(app).get('/nope').set('Origin', 'https://evil.example');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });
});
