import { env } from './env.js';

/** Headers for GitHub's API. The token is optional for REST and required for GraphQL. */
export function githubHeaders(): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'DevConnect-API',
    ...(env.GITHUB_API_TOKEN ? { Authorization: `Bearer ${env.GITHUB_API_TOKEN}` } : {}),
  };
}
