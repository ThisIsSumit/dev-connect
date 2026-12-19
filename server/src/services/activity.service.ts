import { sql } from 'drizzle-orm';

import { db } from '../db/client.js';
import { comments, likes, posts } from '../db/schema/index.js';
import {
  ACTIVITY_DAYS,
  type ActivityLevel,
  activityLevels,
  lastDays,
  localDay,
} from '../lib/activity.js';
import { getGitHubContributions } from './github-contributions.service.js';
import { getGitHubId } from './users.service.js';

/** 20 weeks of something, for the contribution graph. */
export interface Activity {
  /** First and last day, `YYYY-MM-DD`. `to` is today. */
  from: string;
  to: string;
  /** 140, one per day, oldest first. */
  counts: number[];
  levels: ActivityLevel[];
  total: number;
}

/**
 * The contribution graph. People who sign in with GitHub have the one from their GitHub profile;
 * for everyone else it's what they did here.
 */
export async function getContributions(userId: string, timeZone: string): Promise<Activity> {
  const githubId = await getGitHubId(userId);
  return (githubId && (await getGitHubContributions(githubId))) || getActivity(userId, timeZone);
}

/**
 * What a user did on DevConnect each day for the last 140 days (today included), counted in `timeZone`:
 * posts written, comments written and posts liked.
 *
 * Postgres counts events per 15-minute slot (UTC) and Node puts each slot on its local day. Every
 * time zone's offset is a whole number of quarter hours, so a slot never straddles midnight, and
 * the time zone only has to be one Node knows, not one Postgres does (browsers report old names,
 * like Asia/Calcutta, that some Postgres builds don't carry).
 */
export async function getActivity(
  userId: string,
  timeZone: string,
  now = new Date(),
): Promise<Activity> {
  const days = lastDays(now, timeZone, ACTIVITY_DAYS);
  // A day more than the window, so the first local day is covered in any time zone.
  const since = new Date(now.getTime() - (ACTIVITY_DAYS + 1) * 86_400_000);
  const slot = (column: unknown) =>
    sql`date_bin('15 minutes', ${column}, timestamptz '2000-01-01T00:00:00Z')`;
  const result = await db.execute<{ slot: Date | string; count: number }>(sql`
    select slot, count(*)::int as count from (
      select ${slot(posts.createdAt)} as slot from ${posts}
        where ${posts.authorId} = ${userId} and ${posts.createdAt} >= ${since}
      union all
      select ${slot(comments.createdAt)} from ${comments}
        where ${comments.authorId} = ${userId} and ${comments.createdAt} >= ${since}
      union all
      select ${slot(likes.createdAt)} from ${likes}
        where ${likes.userId} = ${userId} and ${likes.createdAt} >= ${since}
    ) events
    group by slot
  `);

  const index = new Map(days.map((day, i) => [day, i]));
  const counts = new Array<number>(days.length).fill(0);
  for (const row of result.rows) {
    const i = index.get(localDay(new Date(row.slot), timeZone));
    if (i !== undefined) counts[i] = (counts[i] ?? 0) + row.count;
  }
  return {
    from: days[0] ?? '',
    to: days.at(-1) ?? '',
    counts,
    levels: activityLevels(counts),
    total: counts.reduce((sum, n) => sum + n, 0),
  };
}
