import { api, useFeatureInfiniteQuery } from '@/lib/api';
import type { DiscoverFilters, Page, Post, TagCount, User } from '@/lib/types';
import { mockSearch } from '@/mocks';

import { filterParams } from './discover';

/** What each kind of search finds. */
export type SearchItem = { people: User; posts: Post; tags: TagCount };
export type SearchType = keyof SearchItem;

const mocks: {
  [T in SearchType]: (q: string, filters: DiscoverFilters) => readonly SearchItem[T][];
} = mockSearch;

/**
 * GET /search?q=&type=&cursor= → Page of users, posts or tags, most relevant first. The last
 * results stay while the next search loads. An empty `q` asks for nothing.
 */
export function useSearch<T extends SearchType>(type: T, q: string, filters: DiscoverFilters) {
  return useFeatureInfiniteQuery<SearchItem[T]>({
    feature: 'discover',
    key: ['search', type, q.toLowerCase(), filters],
    mock: () => mocks[type](q, filters),
    fetch: (cursor, signal) =>
      api.get<Page<SearchItem[T]>>('/search', {
        query: { q, type, cursor: cursor ?? undefined, ...filterParams(filters) },
        signal,
      }),
    enabled: q.length > 0,
    keepPrevious: true,
    persist: false,
  });
}
