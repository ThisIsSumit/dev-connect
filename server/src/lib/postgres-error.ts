/** The Postgres error behind a failed query (Drizzle wraps it in `cause`). */
export function postgresError(err: unknown): { code?: string; constraint?: string } | null {
  for (let e: unknown = err, depth = 0; e && depth < 5; depth++) {
    const candidate = e as { code?: unknown; constraint?: unknown; cause?: unknown };
    if (typeof candidate.code === 'string' && /^[0-9A-Z]{5}$/.test(candidate.code)) {
      return {
        code: candidate.code,
        constraint: typeof candidate.constraint === 'string' ? candidate.constraint : undefined,
      };
    }
    e = candidate.cause;
  }
  return null;
}

/** A row pointed at something that doesn't exist (or no longer does). */
export const isForeignKeyViolation = (err: unknown) => postgresError(err)?.code === '23503';
