import { and, arrayOverlaps, eq, or, type SQL, sql } from 'drizzle-orm';

import { qualified } from '../db/qualified.js';
import { posts, users } from '../db/schema/index.js';
import { searchQuery, textArrayOf } from '../lib/search-query.js';

/** Discover's filter chips. */
export interface DiscoverFilters {
  /** A technology as a tag: `react-native`. */
  topic?: string;
  openToWork?: boolean;
  remote?: boolean;
}

/** People write both #react-native and #reactnative. */
export const topicSpellings = (topic: string) => [...new Set([topic, topic.replaceAll('-', '')])];

/** People with the skill, open to work, whose profile mentions working remotely. */
export function peopleMatching({ topic, openToWork, remote }: DiscoverFilters): SQL | undefined {
  return and(
    topic
      ? sql`public.skill_tags(${users.skills}) && ${textArrayOf(topicSpellings(topic))}`
      : undefined,
    openToWork ? eq(users.openToWork, true) : undefined,
    remote ? sql`${users.searchVector} @@ ${searchQuery('people', ['remote'])}` : undefined,
  );
}

/** Posts with the tag, by someone open to work, that mention or are tagged remote. */
export function postsMatching({ topic, openToWork, remote }: DiscoverFilters): SQL | undefined {
  return and(
    topic ? arrayOverlaps(posts.tags, topicSpellings(topic)) : undefined,
    openToWork
      ? or(
          eq(posts.status, 'open-to-work'),
          sql`exists (select 1 from ${users} where ${qualified(users, 'id')} = ${qualified(posts, 'author_id')} and ${qualified(users, 'open_to_work')})`,
        )
      : undefined,
    remote ? sql`${posts.searchVector} @@ ${searchQuery('posts', ['remote'])}` : undefined,
  );
}
