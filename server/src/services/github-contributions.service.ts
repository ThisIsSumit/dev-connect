import { z } from 'zod';

import { ACTIVITY_DAYS, type ActivityLevel } from '../lib/activity.js';
import { env } from '../lib/env.js';
import { AppError } from '../lib/errors.js';
import { githubHeaders } from '../lib/github.js';
import { logger } from '../lib/logger.js';
import { redis } from '../lib/redis.js';
import type { Activity } from './activity.service.js';

const API_URL = 'https://api.github.com';
const TIMEOUT_MS = 5_000;
/** How soon a new commit shows. */
const FRESH_MS = 10 * 60 * 1000;
/** Older than that, an answer is only used while GitHub can't be reached. */
const KEEP_SECONDS = 7 * 24 * 60 * 60;

const WEEKS = ACTIVITY_DAYS / 7;

/** The same calendar as on their GitHub profile, with private work only if they show it there. */
const QUERY = `query ($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        weeks { contributionDays { date contributionCount contributionLevel } }
      }
    }
  }
}`;

const LEVELS = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
} as const satisfies Record<string, ActivityLevel>;

const accountSchema = z.object({ login: z.string() });
const calendarSchema = z.object({
  data: z.object({
    user: z
      .object({
        contributionsCollection: z.object({
          contributionCalendar: z.object({
            weeks: z.array(
              z.object({
                contributionDays: z.array(
                  z.object({
                    date: z.string(),
                    contributionCount: z.number(),
                    contributionLevel: z.enum(
                      Object.keys(LEVELS) as [keyof typeof LEVELS, ...(keyof typeof LEVELS)[]],
                    ),
                  }),
                ),
              }),
            ),
          }),
        }),
      })
      .nullable(),
  }),
});
type Week = NonNullable<
  z.output<typeof calendarSchema>['data']['user']
>['contributionsCollection']['contributionCalendar']['weeks'][number];

/**
 * GitHub's last 20 weeks, each a column from Sunday to Saturday as on GitHub. The days of this week
 * that are still to come are empty.
 */
export function toActivity(weeks: readonly Week[]): Activity {
  const days = weeks.slice(-WEEKS).flatMap((week) => week.contributionDays);
  const missing = Math.max(0, ACTIVITY_DAYS - days.length);
  const empty = new Array<0>(missing).fill(0);
  const counts = days.map((day) => day.contributionCount);
  return {
    from: days[0]?.date ?? '',
    to: days.at(-1)?.date ?? '',
    counts: [...counts, ...empty],
    levels: [...days.map((day) => LEVELS[day.contributionLevel]), ...empty],
    total: counts.reduce((sum, n) => sum + n, 0),
  };
}

type Cached = { at: number; activity: Activity };

const cacheKey = (githubId: string) => `github:contributions:${githubId}`;

async function readCache(githubId: string): Promise<Cached | null> {
  try {
    const cached = await redis.get(cacheKey(githubId));
    return cached ? (JSON.parse(cached) as Cached) : null;
  } catch (err) {
    logger.debug({ err }, 'GitHub contributions cache unavailable');
    return null;
  }
}

async function writeCache(githubId: string, cached: Cached): Promise<void> {
  try {
    await redis.set(cacheKey(githubId), JSON.stringify(cached), 'EX', KEEP_SECONDS);
  } catch (err) {
    logger.debug({ err }, 'GitHub contributions cache unavailable');
  }
}

/** The answer's JSON, or null for 404. Throws for anything else that isn't a success. */
async function request(path: string, body?: unknown): Promise<unknown> {
  const response = await fetch(`${API_URL}${path}`, {
    ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    headers: { ...githubHeaders(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`GitHub answered ${response.status} to ${path}`);
  return response.json();
}

/** Null when the account is gone. */
async function load(githubId: string): Promise<Activity | null> {
  // The id stays the same when someone renames their account; GraphQL only takes the name.
  const account = await request(`/user/${githubId}`);
  if (!account) return null;
  const { login } = accountSchema.parse(account);
  const answer = await request('/graphql', { query: QUERY, variables: { login } });
  const { user } = calendarSchema.parse(answer).data;
  return user && toActivity(user.contributionsCollection.contributionCalendar.weeks);
}

/**
 * Someone's contributions on GitHub, by their GitHub account id. Null without GITHUB_API_TOKEN
 * (GitHub needs one for this) or when the account is gone. 502 GITHUB_UNAVAILABLE when GitHub fails
 * and nothing is cached: other numbers instead would look like theirs.
 */
export async function getGitHubContributions(githubId: string): Promise<Activity | null> {
  if (!env.GITHUB_API_TOKEN) {
    logger.warn('GITHUB_API_TOKEN is not set, so profiles show DevConnect activity, not GitHub');
    return null;
  }
  const cached = await readCache(githubId);
  if (cached && Date.now() - cached.at < FRESH_MS) return cached.activity;
  try {
    const activity = await load(githubId);
    if (activity) await writeCache(githubId, { at: Date.now(), activity });
    return activity;
  } catch (err) {
    logger.warn({ err }, 'Could not load contributions from GitHub');
    if (cached) return cached.activity;
    throw new AppError(502, 'GITHUB_UNAVAILABLE', "Couldn't reach GitHub. Try again.", {
      cause: err,
    });
  }
}
