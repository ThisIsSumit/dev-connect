import { Router } from 'express';
import { z } from 'zod';

import { currentProfile, requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rate-limit.js';
import { validate, validated } from '../middleware/validate.js';
import { fetchGitHubRepo } from '../services/github-repos.service.js';

export const githubRouter = Router();

/** GitHub's rules: owners are 1-39 letters, digits or single hyphens; repos letters, digits, `._-`. */
export const githubOwnerSchema = z
  .string()
  .regex(
    /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/,
    'not a GitHub user or organisation',
  );
export const githubRepoNameSchema = z
  .string()
  .regex(/^[A-Za-z0-9._-]{1,100}$/, 'not a GitHub repository name')
  .refine((name) => name !== '.' && name !== '..', 'not a GitHub repository name')
  // People paste clone URLs: github.com/owner/repo.git
  .transform((name) => name.replace(/\.git$/i, ''));

const repoParams = {
  params: z.object({ owner: githubOwnerSchema, name: githubRepoNameSchema }),
};

/** The composer's repo card preview. Each lookup may cost a GitHub API call, so it's limited. */
githubRouter.get(
  '/repos/:owner/:name',
  requireAuth(),
  rateLimit({
    name: 'github-repos',
    limit: 30,
    windowSeconds: 60,
    key: (req) => currentProfile(req).id,
  }),
  validate(repoParams),
  async (_req, res) => {
    const { params } = validated(res, repoParams);
    res
      .set('Cache-Control', 'private, max-age=300')
      .json(await fetchGitHubRepo(params.owner, params.name));
  },
);
