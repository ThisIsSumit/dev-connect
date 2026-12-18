import { api, useFeatureQuery } from '@/lib/api';
import type { DiscoverFilters, FollowSuggestion, Job, TagCount } from '@/lib/types';
import { followSuggestions, jobs, matchesPerson, mockTagCounts, trendingTags } from '@/mocks';

/** "See all" shows this many. */
const PEOPLE_LIMIT = 20;
const TAGS_LIMIT = 12;

/** The filters as query parameters (undefined ones are left out). */
export const filterParams = ({ topic, openToWork, remote }: DiscoverFilters) => ({
  topic,
  openToWork: openToWork || undefined,
  remote: remote || undefined,
});

/** GET /discover/people → FollowSuggestion[], best first, without anyone you already follow. */
export function useSuggestedPeople(filters: DiscoverFilters, enabled: boolean) {
  return useFeatureQuery<readonly FollowSuggestion[]>({
    feature: 'discover',
    key: ['people', filters],
    mock: () => followSuggestions.filter(({ user }) => matchesPerson(user, filters)),
    fetch: (signal) =>
      api.get<readonly FollowSuggestion[]>('/discover/people', {
        query: { ...filterParams(filters), limit: PEOPLE_LIMIT },
        signal,
      }),
    enabled,
  });
}

/** GET /discover/trending-tags → the tags on the most posts in the last 7 days. */
export function useTrendingTags(filters: DiscoverFilters, enabled: boolean) {
  return useFeatureQuery<readonly TagCount[]>({
    feature: 'discover',
    key: ['trending-tags', filters],
    mock: () => (Object.values(filters).some(Boolean) ? mockTagCounts(filters) : trendingTags),
    fetch: (signal) =>
      api.get<readonly TagCount[]>('/discover/trending-tags', {
        query: { ...filterParams(filters), limit: TAGS_LIMIT },
        signal,
      }),
    enabled,
  });
}

/** GET /jobs. Not in the API yet, so `jobs` is a feature flag of its own. */
export function useJobs() {
  return useFeatureQuery<readonly Job[]>({
    feature: 'jobs',
    key: ['list'],
    mock: () => jobs,
    fetch: (signal) => api.get<readonly Job[]>('/jobs', { signal }),
  });
}
