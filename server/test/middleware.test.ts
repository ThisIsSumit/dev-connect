import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { AppError } from '../src/lib/errors.js';
import { errorHandler } from '../src/middleware/error-handler.js';
import { validate, validated } from '../src/middleware/validate.js';

const createThing = {
  params: z.object({ id: z.coerce.number().int().positive() }),
  query: z.object({ dryRun: z.enum(['true', 'false']).optional() }),
  body: z.object({ title: z.string().min(1) }),
};

// A throwaway app: the real one has no routes that take input yet.
function testApp() {
  const app = express();
  app.use(express.json());
  app.post('/things/:id', validate(createThing), (_req, res) => {
    const { params, query, body } = validated(res, createThing);
    res.json({ id: params.id, dryRun: query.dryRun ?? null, title: body.title });
  });
  app.get('/app-error', () => {
    throw new AppError(409, 'HANDLE_TAKEN', 'That handle is taken');
  });
  app.get('/zod-error', () => {
    z.object({ n: z.number() }).parse({ n: 'x' });
  });
  app.get('/crash', async () => {
    throw new Error('database exploded');
  });
  app.use(errorHandler);
  return app;
}

describe('validate', () => {
  const app = testApp();

  it('passes parsed, typed values to the handler', async () => {
    const res = await request(app).post('/things/7?dryRun=true').send({ title: 'Hi' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 7, dryRun: 'true', title: 'Hi' });
  });

  it('reports the first problem with where it was', async () => {
    const res = await request(app).post('/things/7').send({ title: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.message).toMatch(/^body\.title: /);
  });

  it('checks params before the body', async () => {
    const res = await request(app).post('/things/abc').send({});
    expect(res.body.error.message).toMatch(/^params\.id: /);
  });
});

describe('errorHandler', () => {
  const app = testApp();

  it('uses an AppError status, code and message', async () => {
    const res = await request(app).get('/app-error');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: { code: 'HANDLE_TAKEN', message: 'That handle is taken' } });
  });

  it('maps a ZodError to 400 VALIDATION_ERROR', async () => {
    const res = await request(app).get('/zod-error');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.message).toMatch(/^n: /);
  });

  it('turns unknown errors, including async ones, into 500 INTERNAL_ERROR', async () => {
    const res = await request(app).get('/crash');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(Object.keys(res.body)).toEqual(['error']);
  });
});
