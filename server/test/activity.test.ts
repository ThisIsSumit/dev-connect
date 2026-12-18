import { describe, expect, it } from 'vitest';

import { activityLevels, isTimeZone } from '../src/lib/activity.js';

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
