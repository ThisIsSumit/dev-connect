import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';

import { env } from '../lib/env.js';
import { logger } from '../lib/logger.js';
import * as schema from './schema/index.js';

export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: 2_000,
  idleTimeoutMillis: 30_000,
});

// An idle client losing its connection must not crash the process; the pool replaces it.
pool.on('error', (err) => logger.error({ err }, 'postgres pool error'));

export const db = drizzle(pool, { schema, casing: 'snake_case' });
export type Db = typeof db;

export async function pingDb(): Promise<void> {
  await db.execute(sql`select 1`);
}
