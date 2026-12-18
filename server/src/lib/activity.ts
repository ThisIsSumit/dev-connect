/** The profile graph: 20 weeks × 7 days. */
export const ACTIVITY_DAYS = 140;

export type ActivityLevel = 0 | 1 | 2 | 3 | 4;

/**
 * Daily counts → the graph's 5 shades. 0 stays 0; other days are scaled against the user's own
 * busiest day in the window, in quarters (so someone who posts once a week still gets a full
 * range). A day at the maximum is level 4.
 */
export function activityLevels(counts: readonly number[]): ActivityLevel[] {
  const max = Math.max(0, ...counts);
  return counts.map((count) => {
    if (count <= 0 || max === 0) return 0;
    return Math.min(4, Math.max(1, Math.ceil((count / max) * 4))) as ActivityLevel;
  });
}

/** Whether `tz` is an IANA time zone this runtime knows, e.g. `Europe/Berlin`. */
export function isTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
