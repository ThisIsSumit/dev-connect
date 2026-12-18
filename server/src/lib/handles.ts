import { z } from 'zod';

/**
 * Handles are lowercase, 3-30 characters of a-z, 0-9, `_` and `.`, start with a letter or digit,
 * and don't end with a dot or contain two in a row. The database's check (users_handle_format)
 * is looser, so seeded handles keep working; new and changed handles must pass this.
 * The app's copy of these rules: app/src/features/onboarding/handle.ts.
 */
export const HANDLE_MIN_LENGTH = 3;
export const HANDLE_MAX_LENGTH = 30;

/**
 * Words that would read as DevConnect itself or clash with routes (`/users/me`). Lowercase.
 * Not secret: the availability check reports them as `reserved`.
 */
export const RESERVED_HANDLES: ReadonlySet<string> = new Set([
  'about',
  'admin',
  'administrator',
  'api',
  'devconnect',
  'discover',
  'edit',
  'feed',
  'help',
  'jobs',
  'login',
  'me',
  'messages',
  'mod',
  'moderator',
  'new',
  'notifications',
  'null',
  'official',
  'onboarding',
  'root',
  'search',
  'security',
  'settings',
  'signin',
  'signup',
  'staff',
  'suggestions',
  'support',
  'system',
  'team',
  'undefined',
  'www',
]);

/** A handle as typed: trimmed, without a leading @, lowercased, then checked. */
export const handleSchema = z
  .string()
  .trim()
  .transform((s) => s.replace(/^@/, '').toLowerCase())
  .pipe(
    z
      .string()
      .min(HANDLE_MIN_LENGTH, `must be at least ${HANDLE_MIN_LENGTH} characters`)
      .max(HANDLE_MAX_LENGTH, `must be at most ${HANDLE_MAX_LENGTH} characters`)
      .regex(/^[a-z0-9_.]+$/, 'may only contain a-z, 0-9, "_" and "."')
      .regex(/^[a-z0-9]/, 'must start with a letter or digit')
      .refine((s) => !s.endsWith('.'), 'must not end with "."')
      .refine((s) => !s.includes('..'), 'must not contain ".."'),
  );

/** Any handle-looking path segment, for lookups: existing handles may predate the rules above. */
export const handleLookupSchema = z
  .string()
  .trim()
  .max(64)
  .transform((s) => s.replace(/^@/, '').toLowerCase());

export function isReservedHandle(handle: string): boolean {
  return RESERVED_HANDLES.has(handle.toLowerCase());
}
