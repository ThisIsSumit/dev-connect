// Runs before each test file, ahead of any import of src/, so the env loader always passes and
// nothing depends on a local .env. No test connects to Postgres or Redis.
process.env['NODE_ENV'] = 'test';
process.env['LOG_LEVEL'] = 'silent';
process.env['DATABASE_URL'] = 'postgres://test:test@localhost:5432/test';
process.env['REDIS_URL'] = 'redis://localhost:6379';
process.env['CORS_ORIGINS'] = 'http://localhost:8081';
// dotenv never overrides variables that are already set, so blanking these keeps a developer's
// real keys in server/.env out of the tests.
for (const key of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) {
  process.env[key] = '';
}
