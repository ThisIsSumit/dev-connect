import type { TechStack } from '@/lib/types';

/** Trending this week, most posts first. */
export const trendingStacks: readonly TechStack[] = [
  {
    id: 's_expo_trpc',
    name: 'Expo + tRPC',
    technologies: ['expo', 'trpc', 'drizzle'],
    postsThisWeek: 1_284,
    growthPercent: 38,
  },
  {
    id: 's_rust_axum',
    name: 'Rust + Axum',
    technologies: ['rust', 'axum', 'sqlx'],
    postsThisWeek: 962,
    growthPercent: 21,
  },
  {
    id: 's_go_temporal',
    name: 'Go + Temporal',
    technologies: ['go', 'temporal', 'postgres'],
    postsThisWeek: 540,
    growthPercent: 12,
  },
  {
    id: 's_bun_hono',
    name: 'Bun + Hono',
    technologies: ['bun', 'hono', 'typescript'],
    postsThisWeek: 487,
    growthPercent: -4,
  },
];
