import { Router } from 'express';
import { z } from 'zod';

import { currentUser, requireAuth } from '../middleware/auth.js';
import { validate, validated } from '../middleware/validate.js';
import { suggestDevelopers } from '../services/users.service.js';

export const onboardingRouter = Router();

export const SUGGESTION_COUNT = 5;

const suggestions = {
  query: z.object({
    /** Comma-separated, e.g. `TypeScript,React Native,Go`: the skills picked in step 2. */
    skills: z
      .string()
      .max(1000)
      .default('')
      .transform((s) =>
        s
          .split(',')
          .map((skill) => skill.trim())
          .filter(Boolean)
          .slice(0, 30),
      ),
  }),
};

/**
 * Developers to follow in onboarding's last step, before the profile exists: the people who share
 * most of `skills`, then the most followed. 200 FollowSuggestion[] (at most 5).
 */
onboardingRouter.get(
  '/suggestions',
  requireAuth({ profile: false }),
  validate(suggestions),
  async (req, res) => {
    const { query } = validated(res, suggestions);
    const result = await suggestDevelopers(query.skills, {
      excludeUserId: currentUser(req).profile?.id,
      limit: SUGGESTION_COUNT,
    });
    res.set('Cache-Control', 'no-store').json(result);
  },
);
