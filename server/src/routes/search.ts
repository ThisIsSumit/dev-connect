import { Router } from 'express';
import { z } from 'zod';

import { currentProfile, requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rate-limit.js';
import { validate, validated } from '../middleware/validate.js';
import {
  SEARCH_TYPES,
  searchPeople,
  searchPosts,
  searchTags,
  type SearchType,
} from '../services/search.service.js';
import { filtersQuery } from './discover.js';

export const searchRouter = Router();

/** Enough for someone typing without pause (the app waits for a gap before asking). */
export const SEARCHES_PER_MINUTE = 120;

const searchSchema = {
  query: z.object({
    q: z.string().trim().min(1, 'what are you looking for?').max(100),
    type: z.enum(SEARCH_TYPES),
    cursor: z.string().max(100).optional(),
    ...filtersQuery,
  }),
};

const SEARCHES = {
  people: searchPeople,
  posts: searchPosts,
  tags: searchTags,
} satisfies Record<SearchType, unknown>;

/**
 * Full-text search, 20 a page: `{ items, nextCursor }` of User, Post or `{ tag, posts }`, most
 * relevant first. Every word must match; the last may be unfinished. Limited to
 * SEARCHES_PER_MINUTE per user. 400 INVALID_CURSOR.
 */
searchRouter.get(
  '/',
  requireAuth(),
  rateLimit({
    name: 'search',
    limit: SEARCHES_PER_MINUTE,
    windowSeconds: 60,
    key: (req) => currentProfile(req).id,
  }),
  validate(searchSchema),
  async (req, res) => {
    const { q, type, ...options } = validated(res, searchSchema).query;
    const page = await SEARCHES[type](q, { ...options, viewerId: currentProfile(req).id });
    res.set('Cache-Control', 'private, no-store').json(page);
  },
);
