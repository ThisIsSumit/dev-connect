import type { FollowSuggestion } from '@/lib/types';

import { ada, hana, kofi, tomas } from './users';

export const followSuggestions: readonly FollowSuggestion[] = [
  { user: ada, reason: 'Followed by Mara and 3 others', mutualFollowers: 4 },
  { user: hana, reason: 'Popular in TypeScript', mutualFollowers: 2 },
  { user: tomas, reason: 'Followed by Lea', mutualFollowers: 1 },
  { user: kofi, reason: 'New to DevConnect', mutualFollowers: 0 },
];
