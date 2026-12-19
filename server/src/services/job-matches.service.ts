import { sql } from 'drizzle-orm';

import { db } from '../db/client.js';
import { jobs, notifications, notificationSettings, users } from '../db/schema/index.js';
import { enqueuePush } from '../jobs/queues.js';

/** A job matches when you have at least this share of its tags. */
export const MIN_STACK_MATCH = 0.5;

const BATCH = 500;

/**
 * Tells people about jobs from the last day that fit their skills, once each. Runs every few
 * minutes (worker.ts) rather than when a job is added, so it also finds jobs for skills someone
 * has only just added.
 */
export async function notifyJobMatches(): Promise<void> {
  for (;;) {
    const { rows } = await db.execute<{ id: string }>(sql`
      insert into ${notifications} (type, user_id, actor_id, job_id)
      select 'job', u.id, j.posted_by_id, j.id
      from ${jobs} j
      join ${users} u on public.skill_tags(u.skills) && j.tags
      left join ${notificationSettings} s on s.user_id = u.id
      where j.created_at > now() - interval '1 day'
        and j.posted_by_id is distinct from u.id
        and coalesce(s.jobs, true)
        and (select count(*) from unnest(j.tags) tag where tag = any(public.skill_tags(u.skills)))
          >= cardinality(j.tags) * ${MIN_STACK_MATCH}::float8
        and not exists (
          select 1 from ${notifications} n where n.job_id = j.id and n.user_id = u.id
        )
      order by j.created_at, u.id
      limit ${BATCH}
      on conflict do nothing
      returning id
    `);
    for (const { id } of rows) await enqueuePush(id);
    if (rows.length < BATCH) return;
  }
}
