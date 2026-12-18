import { describe, expect, it } from 'vitest';

import { envSchema, formatEnvError } from '../src/lib/env.js';

const valid = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
};

describe('envSchema', () => {
  it('applies defaults and splits CORS origins', () => {
    const env = envSchema.parse({ ...valid, CORS_ORIGINS: 'http://a.test, http://b.test,' });
    expect(env.PORT).toBe(3000);
    expect(env.NODE_ENV).toBe('development');
    expect(env.CORS_ORIGINS).toEqual(['http://a.test', 'http://b.test']);
  });

  it('coerces PORT from a string', () => {
    expect(envSchema.parse({ ...valid, PORT: '8080' }).PORT).toBe(8080);
  });

  it('lists every bad key in one readable message', () => {
    const result = envSchema.safeParse({ PORT: 'abc', REDIS_URL: 'http://x' });
    expect(result.success).toBe(false);
    if (result.success) return;
    const message = formatEnvError(result.error);
    expect(message).toContain('- PORT:');
    expect(message).toContain('- DATABASE_URL:');
    expect(message).toContain('- REDIS_URL: must be a redis:// URL');
  });

  it('needs the GitHub client ID and secret together', () => {
    const idOnly = envSchema.safeParse({ ...valid, GITHUB_CLIENT_ID: 'id' });
    expect(idOnly.success).toBe(false);
    if (!idOnly.success) expect(formatEnvError(idOnly.error)).toContain('GITHUB_CLIENT_SECRET');
    expect(
      envSchema.safeParse({ ...valid, GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 's' }).success,
    ).toBe(true);
    expect(envSchema.safeParse(valid).success).toBe(true);
  });

  it('needs the three Cloudinary keys together', () => {
    const partial = envSchema.safeParse({ ...valid, CLOUDINARY_CLOUD_NAME: 'demo' });
    expect(partial.success).toBe(false);
    if (!partial.success) {
      const message = formatEnvError(partial.error);
      expect(message).toContain('CLOUDINARY_API_KEY');
      expect(message).toContain('CLOUDINARY_API_SECRET');
    }
    const all = {
      CLOUDINARY_CLOUD_NAME: 'demo',
      CLOUDINARY_API_KEY: '1',
      CLOUDINARY_API_SECRET: 's',
    };
    expect(envSchema.safeParse({ ...valid, ...all }).success).toBe(true);
  });

  it('requires Firebase and forbids the emulator in production', () => {
    const missing = envSchema.safeParse({ ...valid, NODE_ENV: 'production' });
    expect(missing.success).toBe(false);
    if (!missing.success) expect(formatEnvError(missing.error)).toContain('FIREBASE_PROJECT_ID');

    const emulator = envSchema.safeParse({
      ...valid,
      NODE_ENV: 'production',
      FIREBASE_PROJECT_ID: 'devconnect',
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
    });
    expect(emulator.success).toBe(false);
  });

  it('treats blank optional keys as unset', () => {
    expect(envSchema.parse({ ...valid, FIREBASE_PROJECT_ID: '  ' }).FIREBASE_PROJECT_ID).toBe(
      undefined,
    );
  });
});
