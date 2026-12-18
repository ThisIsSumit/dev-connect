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

const DAY_MS = 86_400_000;

/** The calendar day `instant` falls on in `timeZone`, as `YYYY-MM-DD`. */
export function localDay(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/** The last `count` days up to today in `timeZone`, oldest first, as `YYYY-MM-DD`. */
export function lastDays(now: Date, timeZone: string, count = ACTIVITY_DAYS): string[] {
  const today = Date.parse(`${localDay(now, timeZone)}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) =>
    new Date(today - (count - 1 - i) * DAY_MS).toISOString().slice(0, 10),
  );
}
