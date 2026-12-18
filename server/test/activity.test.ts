import { describe, expect, it } from 'vitest';

import { activityLevels, isTimeZone, lastDays, localDay } from '../src/lib/activity.js';

describe('activityLevels', () => {
  it('keeps empty days at 0 and the busiest day at 4', () => {
    expect(activityLevels([0, 1, 2, 3, 4, 8])).toEqual([0, 1, 1, 2, 2, 4]);
  });

  it('scales against the user’s own maximum', () => {
    expect(activityLevels([1, 0, 1])).toEqual([4, 0, 4]);
    expect(activityLevels([1, 10, 25, 26, 51, 75, 76, 100])).toEqual([1, 1, 1, 2, 3, 3, 4, 4]);
  });

  it('handles an empty history', () => {
    expect(activityLevels(new Array(140).fill(0))).toEqual(new Array(140).fill(0));
    expect(activityLevels([])).toEqual([]);
  });
});

describe('isTimeZone', () => {
  it.each(['UTC', 'Asia/Kolkata', 'America/New_York'])('accepts %s', (tz) => {
    expect(isTimeZone(tz)).toBe(true);
  });
  it.each(['Mars/Olympus', 'utc; drop table users', ''])('rejects %j', (tz) => {
    expect(isTimeZone(tz)).toBe(false);
  });
});

describe('localDay', () => {
  const instant = new Date('2026-03-01T20:00:00Z');
  it.each([
    ['UTC', '2026-03-01'],
    ['Asia/Kolkata', '2026-03-02'],
    ['Asia/Calcutta', '2026-03-02'],
    ['America/Los_Angeles', '2026-03-01'],
    ['Pacific/Kiritimati', '2026-03-02'],
  ])('in %s', (tz, day) => {
    expect(localDay(instant, tz)).toBe(day);
  });
});

describe('lastDays', () => {
  it('ends on today in the time zone and runs oldest first', () => {
    const days = lastDays(new Date('2026-03-01T20:00:00Z'), 'Asia/Kolkata', 140);
    expect(days).toHaveLength(140);
    expect(days.at(-1)).toBe('2026-03-02');
    expect(days[0]).toBe('2025-10-14');
    expect(new Set(days).size).toBe(140);
  });

  it('keeps calendar days across a daylight-saving change', () => {
    const days = lastDays(new Date('2026-03-10T12:00:00Z'), 'America/New_York', 3);
    expect(days).toEqual(['2026-03-08', '2026-03-09', '2026-03-10']);
  });
});
