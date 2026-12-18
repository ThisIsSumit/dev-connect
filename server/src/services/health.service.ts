import { pingDb } from '../db/client.js';
import { logger } from '../lib/logger.js';
import { redis } from '../lib/redis.js';

export type CheckStatus = 'ok' | 'error';

export interface HealthReport {
  status: 'ok' | 'degraded';
  /** Seconds since the process started. */
  uptime: number;
  checks: { db: CheckStatus; redis: CheckStatus };
}

/** No single dependency may hold up the health endpoint for longer than this. */
const CHECK_TIMEOUT_MS = 1_000;

async function runCheck(name: string, check: () => Promise<unknown>): Promise<CheckStatus> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${name} check timed out`)), CHECK_TIMEOUT_MS);
  });
  try {
    await Promise.race([check(), timeout]);
    return 'ok';
  } catch (err) {
    logger.warn({ err, check: name }, 'health check failed');
    return 'error';
  } finally {
    clearTimeout(timer);
  }
}

export async function getHealth(): Promise<HealthReport> {
  const [db, redisStatus] = await Promise.all([
    runCheck('db', pingDb),
    runCheck('redis', () => redis.ping()),
  ]);
  const checks = { db, redis: redisStatus };
  return {
    status: Object.values(checks).every((s) => s === 'ok') ? 'ok' : 'degraded',
    uptime: Math.round(process.uptime()),
    checks,
  };
}
