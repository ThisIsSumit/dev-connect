import { sql } from 'drizzle-orm';

import { db } from '../db/client.js';
import { comments, likes, posts } from '../db/schema/index.js';
import { ACTIVITY_DAYS, type ActivityLevel, activityLevels } from '../lib/activity.js';

export interface Activity {
  /** First and last day, `YYYY-MM-DD` in the requested time zone. `to` is today. */
  from: string;
  to: string;
  /** One per day, oldest first: posts + comments + likes. */
  counts: number[];
  levels: ActivityLevel[];
  total: number;
}

/**
 * What a user did each day for the last 140 days (today included), counted in `timeZone`:
 * posts written, comments written and posts liked.
 */
export async function getActivity(userId: string, timeZone: string): Promise<Activity> {
  // A day more than the window, so events late on the first day in any time zone are included.
  const since = sql`now() - make_interval(days => ${ACTIVITY_DAYS + 1})`;
  const day = (column: unknown) => sql`(${column} at time zone ${timeZone})::date`;
  const result = await db.execute<{ day: string; count: number }>(sql`
    with days as (
      select generate_series(
        (now() at time zone ${timeZone})::date - ${ACTIVITY_DAYS - 1}::int,
        (now() at time zone ${timeZone})::date,
        interval '1 day'
      )::date as day
    ),
    events as (
      select ${day(posts.createdAt)} as day from ${posts}
        where ${posts.authorId} = ${userId} and ${posts.createdAt} >= ${since}
      union all
      select ${day(comments.createdAt)} from ${comments}
        where ${comments.authorId} = ${userId} and ${comments.createdAt} >= ${since}
      union all
      select ${day(likes.createdAt)} from ${likes}
        where ${likes.userId} = ${userId} and ${likes.createdAt} >= ${since}
    )
    select to_char(days.day, 'YYYY-MM-DD') as day, count(events.day)::int as count
    from days left join events on events.day = days.day
    group by days.day
    order by days.day
  `);

  const counts = result.rows.map((r) => r.count);
  return {
    from: result.rows[0]?.day ?? '',
    to: result.rows.at(-1)?.day ?? '',
    counts,
    levels: activityLevels(counts),
    total: counts.reduce((sum, n) => sum + n, 0),
  };
}
