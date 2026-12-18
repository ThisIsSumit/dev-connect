import type { ISODateString } from '@/lib/types';

/**
 * Mock timestamps are relative to when this module loads, so the UI shows "12m", "3h", etc.
 * Caveat for web dev only: the server render's copy of this module can be older than the browser's,
 * which shows up as a hydration warning on relative times. Native is unaffected.
 */
const LOADED_AT = Date.now();

export function ago({
  m = 0,
  h = 0,
  d = 0,
}: {
  m?: number;
  h?: number;
  d?: number;
}): ISODateString {
  return new Date(LOADED_AT - ((d * 24 + h) * 60 + m) * 60_000).toISOString();
}
