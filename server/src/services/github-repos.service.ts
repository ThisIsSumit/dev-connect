import type { Repo } from '../db/schema/posts.js';
import { env } from '../lib/env.js';
import { AppError, notFound } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { redis } from '../lib/redis.js';

const API_URL = 'https://api.github.com/repos';
const TIMEOUT_MS = 5_000;
/** Stars and descriptions change slowly; a short cache keeps the composer and POST /posts cheap. */
const CACHE_SECONDS = 600;

/** The fields of GitHub's repository object that a card shows. */
interface GitHubRepo {
  name: string;
  owner: { login: string };
  description: string | null;
  language: string | null;
  stargazers_count: number;
  license: { spdx_id: string | null } | null;
  private: boolean;
}

const cacheKey = (owner: string, name: string) =>
  `github:repo:${owner.toLowerCase()}/${name.toLowerCase()}`;

function toRepo(data: GitHubRepo): Repo {
  const license = data.license?.spdx_id;
  return {
    owner: data.owner.login,
    name: data.name,
    ...(data.description ? { description: data.description } : {}),
    ...(data.language ? { language: data.language } : {}),
    stars: data.stargazers_count,
    ...(license && license !== 'NOASSERTION' ? { license } : {}),
  };
}

async function readCache(key: string): Promise<Repo | null> {
  try {
    const cached = await redis.get(key);
    return cached ? (JSON.parse(cached) as Repo) : null;
  } catch (err) {
    logger.debug({ err }, 'GitHub repo cache unavailable');
    return null;
  }
}

async function writeCache(key: string, repo: Repo): Promise<void> {
  try {
    await redis.set(key, JSON.stringify(repo), 'EX', CACHE_SECONDS);
  } catch (err) {
    logger.debug({ err }, 'GitHub repo cache unavailable');
  }
}

/**
 * A public GitHub repository as a card: name, description, language, stars and licence.
 * 404 REPO_NOT_FOUND for missing or private repos, 503 GITHUB_RATE_LIMITED when GitHub's quota
 * is used up, 502 GITHUB_UNAVAILABLE when it can't be reached.
 */
export async function fetchGitHubRepo(owner: string, name: string): Promise<Repo> {
  const key = cacheKey(owner, name);
  const cached = await readCache(key);
  if (cached) return cached;

  let response: Response;
  try {
    response = await fetch(`${API_URL}/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'DevConnect-API',
        ...(env.GITHUB_API_TOKEN ? { Authorization: `Bearer ${env.GITHUB_API_TOKEN}` } : {}),
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    logger.warn({ err }, 'GitHub repo lookup: request failed');
    throw new AppError(502, 'GITHUB_UNAVAILABLE', "Couldn't reach GitHub. Try again.", {
      cause: err,
    });
  }

  if (response.status === 404 || response.status === 451) {
    throw notFound(`No public GitHub repository ${owner}/${name}`, 'REPO_NOT_FOUND');
  }
  if (response.status === 403 || response.status === 429) {
    logger.warn(
      { status: response.status, remaining: response.headers.get('x-ratelimit-remaining') },
      'GitHub repo lookup: rate limited',
    );
    throw new AppError(
      503,
      'GITHUB_RATE_LIMITED',
      'GitHub is limiting lookups right now. Try again in a few minutes.',
    );
  }
  if (!response.ok) {
    logger.warn({ status: response.status }, 'GitHub repo lookup: unexpected status');
    throw new AppError(502, 'GITHUB_UNAVAILABLE', "Couldn't reach GitHub. Try again.");
  }

  const data = (await response.json()) as GitHubRepo;
  if (data.private) {
    throw notFound(`No public GitHub repository ${owner}/${name}`, 'REPO_NOT_FOUND');
  }
  const repo = toRepo(data);
  await writeCache(key, repo);
  return repo;
}
