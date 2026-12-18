import type { DiscoverFilters, Post, TagCount, User } from '@/lib/types';

import { posts } from './posts';
import { users } from './users';

// Stands in for GET /search and the filter chips while Discover is mocked: the same rules as the
// server (every word must match), except that any word may be unfinished and nothing is stemmed.

const words = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? [];

const matches = (q: string, ...fields: readonly (string | undefined)[]) => {
  const terms = words(q);
  const indexed = words(fields.join(' '));
  return terms.length > 0 && terms.every((t) => indexed.some((w) => w.startsWith(t)));
};

/** "React Native" → "react-native", the form tags use. */
const slug = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '-');
const isTopic = (topic: string, tag: string) => tag === topic || tag === topic.replaceAll('-', '');

export const matchesPerson = (user: User, { topic, openToWork, remote }: DiscoverFilters) =>
  (!topic || user.skills.some((s) => isTopic(topic, slug(s)))) &&
  (!openToWork || Boolean(user.openToWork)) &&
  (!remote || matches('remote', user.headline, user.bio, user.location));

const matchesPost = (post: Post, { topic, openToWork, remote }: DiscoverFilters) =>
  (!topic || Boolean(post.tags?.some((t) => isTopic(topic, t)))) &&
  (!openToWork || post.status === 'open-to-work' || Boolean(post.author.openToWork)) &&
  (!remote || matches('remote', post.body, ...(post.tags ?? [])));

/** Tags on the mock posts that pass the filters, most used first. */
export function mockTagCounts(filters: DiscoverFilters): readonly TagCount[] {
  const counts = new Map<string, number>();
  for (const post of posts.filter((p) => matchesPost(p, filters))) {
    for (const tag of post.tags ?? []) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts]
    .map(([tag, n]) => ({ tag, posts: n }))
    .sort((a, b) => b.posts - a.posts || a.tag.localeCompare(b.tag));
}

export const mockSearch = {
  people: (q: string, filters: DiscoverFilters) =>
    users.filter(
      (u) =>
        matchesPerson(u, filters) &&
        matches(q, u.name, u.handle, u.headline, u.bio, u.location, ...u.skills),
    ),
  posts: (q: string, filters: DiscoverFilters) =>
    posts.filter((p) => matchesPost(p, filters) && matches(q, p.body, ...(p.tags ?? []))),
  tags: (q: string, filters: DiscoverFilters) =>
    mockTagCounts(filters).filter(({ tag }) => matches(q, tag)),
};
