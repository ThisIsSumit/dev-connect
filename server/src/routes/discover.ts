import { Router } from 'express';
import { z } from 'zod';

import { currentProfile, requireAuth } from '../middleware/auth.js';
import { validate, validated } from '../middleware/validate.js';
import { suggestPeople, trendingTags } from '../services/discover.service.js';
import { tagSchema } from './posts.js';

export const discoverRouter = Router();

/** Discover's filter chips, shared with GET /search. They combine. */
export const filtersQuery = {
  /** A technology as a tag: `react-native`. */
  topic: tagSchema.optional(),
  openToWork: z.stringbool().optional(),
  remote: z.stringbool().optional(),
};

const peopleSchema = {
  query: z.object({
    ...filtersQuery,
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
};

/**
 * Developers to follow, best first: shared skills, then followed by people you follow, then
 * recently active. Never you or anyone you already follow. 200 FollowSuggestion[].
 */
discoverRouter.get('/people', requireAuth(), validate(peopleSchema), async (req, res) => {
  const { query } = validated(res, peopleSchema);
  res
    .set('Cache-Control', 'private, no-store')
    .json(await suggestPeople(currentProfile(req).id, query));
});

const trendingSchema = {
  query: z.object({
    ...filtersQuery,
    limit: z.coerce.number().int().min(1).max(30).default(10),
  }),
};

/** The tags on most posts in the last 7 days. 200 `{ tag, posts }[]`. */
discoverRouter.get('/trending-tags', requireAuth(), validate(trendingSchema), async (_req, res) => {
  const { query } = validated(res, trendingSchema);
  res.set('Cache-Control', 'private, max-age=60').json(await trendingTags(query));
});
