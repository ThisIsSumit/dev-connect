import { api, useFeatureQuery } from '@/lib/api';
import type { FollowSuggestion, Job, TechStack } from '@/lib/types';
import { followSuggestions, jobs, trendingStacks } from '@/mocks';

export type DiscoverData = {
  suggestions: readonly FollowSuggestion[];
  stacks: readonly TechStack[];
  jobs: readonly Job[];
};

/** GET /discover → everything the Discover tab shows, in one round trip. */
export function useDiscover() {
  return useFeatureQuery<DiscoverData>({
    feature: 'discover',
    key: ['home'],
    mock: () => ({ suggestions: followSuggestions, stacks: trendingStacks, jobs }),
    fetch: (signal) => api.get<DiscoverData>('/discover', { signal }),
  });
}
