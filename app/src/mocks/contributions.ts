import type { ContributionLevel } from '@/components/ui';
import { contributionGraph } from '@/theme';

const CELLS = contributionGraph.weeks * contributionGraph.days;

/** Deterministic pseudo-random generator (mulberry32) so each user's graph is stable. */
function seeded(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 20 weeks × 7 days of activity for a user, plus the total contribution count. */
export function getContributions(userId: string): {
  levels: readonly ContributionLevel[];
  total: number;
} {
  const rand = seeded(userId);
  const levels: ContributionLevel[] = [];
  let total = 0;
  for (let i = 0; i < CELLS; i++) {
    const day = i % contributionGraph.days;
    const weekend = day === 0 || day === 6;
    const r = rand() * (weekend ? 0.6 : 1);
    const level: ContributionLevel = r < 0.3 ? 0 : r < 0.55 ? 1 : r < 0.75 ? 2 : r < 0.9 ? 3 : 4;
    levels.push(level);
    total += [0, 1, 3, 6, 10][level] ?? 0;
  }
  return { levels, total };
}
