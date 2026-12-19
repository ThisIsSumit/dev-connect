import { and, desc, eq, gt, ne, sql } from 'drizzle-orm';

import { db } from '../db/client.js';
import { comments, follows, posts, users } from '../db/schema/index.js';
import { textArrayOf } from '../lib/search-query.js';
import { skillTag } from '../lib/skill-tag.js';
import { type DiscoverFilters, peopleMatching, postsMatching } from './discover-filters.js';
import { type FollowSuggestion, getUsersByIds } from './users.service.js';

export const TRENDING_WINDOW_DAYS = 7;
export const ACTIVE_WINDOW_DAYS = 14;

/**
 * How suggestions rank: 3 a shared skill, 2 a person you follow who follows them, 1 a post or
 * comment in the last ACTIVE_WINDOW_DAYS. Each counts up to 5 times, so one busy account can't
 * outrank everyone. Ties go to the most followed.
 */
export const SUGGESTION_WEIGHTS = { skill: 3, mutual: 2, activity: 1 } as const;
export const SUGGESTION_CAP = 5;

/** Who gets scored: enough for a good top 50 without ranking every user. */
const CANDIDATES = { following: 500, recentActivity: 2_000, skilled: 500, popular: 100 } as const;

type SuggestionRow = {
  id: string;
  shared: string[];
  mutual: number;
  via: string | null;
  active: number;
};

/** Why they're suggested, strongest reason first. */
export function suggestionReason(row: Omit<SuggestionRow, 'id'>): string {
  if (row.mutual > 0 && row.via) {
    const others = row.mutual - 1;
    const first = row.via.split(/\s+/)[0] ?? row.via;
    if (others === 0) return `Followed by ${first}`;
    return `Followed by ${first} and ${others} other${others === 1 ? '' : 's'}`;
  }
  if (row.shared.length > 0) return `Also works with ${row.shared.slice(0, 2).join(' and ')}`;
  if (row.active > 0) return 'Active recently';
  return 'Popular on DevConnect';
}

/**
 * People the viewer might follow, best first: never themselves or anyone they already follow.
 * Candidates are people followed by the people they follow, people who share a skill, recently
 * active people and the most followed; see SUGGESTION_WEIGHTS for the score.
 */
export async function suggestPeople(
  viewerId: string,
  options: DiscoverFilters & { limit: number },
): Promise<FollowSuggestion[]> {
  const [viewer] = await db
    .select({ skills: users.skills })
    .from(users)
    .where(eq(users.id, viewerId));
  const mySkills = textArrayOf([...new Set((viewer?.skills ?? []).map(skillTag).filter(Boolean))]);

  // Applied where candidates are picked too, so a limit there never drops people who'd qualify.
  const eligible = and(
    ne(users.id, viewerId),
    sql`not exists (select 1 from ${follows} where ${follows.followerId} = ${viewerId} and ${follows.followeeId} = ${users.id})`,
    peopleMatching(options),
  );
  const since = sql`now() - make_interval(days => ${ACTIVE_WINDOW_DAYS})`;
  const { skill, mutual, activity } = SUGGESTION_WEIGHTS;

  const { rows } = await db.execute<SuggestionRow>(sql`
    with mine as (
      select ${follows.followeeId} as id from ${follows}
      where ${follows.followerId} = ${viewerId}
      order by ${follows.createdAt} desc
      limit ${CANDIDATES.following}
    ),
    mutuals as (
      select ${follows.followeeId} as id, count(*)::int as n,
        (array_agg(${follows.followerId} order by ${follows.createdAt} desc))[1] as via
      from ${follows} join mine on mine.id = ${follows.followerId}
      group by 1
    ),
    active as (
      select id, count(*)::int as n from (
        (select ${posts.authorId} as id from ${posts} where ${posts.createdAt} > ${since}
          order by ${posts.createdAt} desc limit ${CANDIDATES.recentActivity})
        union all
        (select ${comments.authorId} from ${comments} where ${comments.createdAt} > ${since}
          order by ${comments.createdAt} desc limit ${CANDIDATES.recentActivity})
      ) recent
      group by id
    ),
    skilled as (
      select ${users.id} as id from ${users}
      where public.skill_tags(${users.skills}) && ${mySkills} and ${eligible}
      order by ${users.followersCount} desc
      limit ${CANDIDATES.skilled}
    ),
    popular as (
      select ${users.id} as id from ${users} where ${eligible}
      order by ${users.followersCount} desc
      limit ${CANDIDATES.popular}
    ),
    candidates as (
      select id from mutuals union select id from active
      union select id from skilled union select id from popular
    ),
    facts as (
      select ${users.id} as id, ${users.followersCount} as followers,
        array(select s from unnest(${users.skills}) as s
          where public.skill_tags(array[s]) && ${mySkills}) as shared,
        coalesce(mutuals.n, 0) as mutual, mutuals.via, coalesce(active.n, 0) as active
      from candidates
      join ${users} on ${users.id} = candidates.id
      left join mutuals on mutuals.id = candidates.id
      left join active on active.id = candidates.id
      where ${eligible}
    )
    select facts.id, facts.shared, facts.mutual, facts.active, ${users.name} as via
    from facts left join ${users} on ${users.id} = facts.via
    order by
      ${skill} * least(cardinality(facts.shared), ${SUGGESTION_CAP})
        + ${mutual} * least(facts.mutual, ${SUGGESTION_CAP})
        + ${activity} * least(facts.active, ${SUGGESTION_CAP}) desc,
      facts.followers desc, facts.id
    limit ${options.limit}`);

  const people = await getUsersByIds(
    rows.map((r) => r.id),
    viewerId,
  );
  return rows.flatMap((row) => {
    const user = people.get(row.id);
    return user ? [{ user, reason: suggestionReason(row), mutualFollowers: row.mutual }] : [];
  });
}

/** A tag and how many posts have it. */
export interface TagCount {
  /** Lowercase, without the #. */
  tag: string;
  posts: number;
}

/** The tags on most posts in the last TRENDING_WINDOW_DAYS. */
export async function trendingTags(
  options: DiscoverFilters & { limit: number },
): Promise<TagCount[]> {
  const tag = sql<string>`unnest(${posts.tags})`.as('tag');
  const recent = db
    .select({ tag })
    .from(posts)
    .where(
      and(
        gt(posts.createdAt, sql`now() - make_interval(days => ${TRENDING_WINDOW_DAYS})`),
        postsMatching(options),
      ),
    )
    .as('recent');
  const count = sql<number>`count(*)::int`;
  return db
    .select({ tag: recent.tag, posts: count })
    .from(recent)
    .groupBy(recent.tag)
    .orderBy(desc(count), recent.tag)
    .limit(options.limit);
}
