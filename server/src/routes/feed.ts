import { type Request, type Response, Router } from 'express';
import { z } from 'zod';

import { isExactTimestamp } from '../lib/post-cursor.js';
import { currentProfile, requireAuth } from '../middleware/auth.js';
import { validate, validated } from '../middleware/validate.js';
import {
  type FeedPage,
  followingFeed,
  forYouFeed,
  newPostCount,
  questionsFeed,
} from '../services/feed.service.js';

export const feedRouter = Router();

const pageSchema = { query: z.object({ cursor: z.string().max(300).optional() }) };

/**
 * A feed tab: `{ items, nextCursor, asOf }`, 20 posts a page. Pass `nextCursor` back as `cursor`
 * for the next page; 400 INVALID_CURSOR for anything else.
 */
const feedHandler =
  (load: (viewerId: string, cursor?: string) => Promise<FeedPage>) =>
  async (req: Request, res: Response) => {
    const { query } = validated(res, pageSchema);
    res
      .set('Cache-Control', 'private, no-store')
      .json(await load(currentProfile(req).id, query.cursor));
  };

/** Posts by the people you follow, newest first. */
feedRouter.get('/following', requireAuth(), validate(pageSchema), feedHandler(followingFeed));
/** Recent posts ranked by engagement and age, boosted when tags match your skills. */
feedRouter.get('/for-you', requireAuth(), validate(pageSchema), feedHandler(forYouFeed));
/** The Q&A tab: questions, newest first. */
feedRouter.get('/questions', requireAuth(), validate(pageSchema), feedHandler(questionsFeed));

const newCountSchema = {
  params: z.object({ tab: z.enum(['following', 'for-you', 'questions']) }),
  query: z.object({
    since: z.string().refine(isExactTimestamp, 'an ISO timestamp, as a feed page’s asOf'),
  }),
};

/** `{ count }`: posts newer than a page's `asOf` that the tab would show, at most 20. The app polls it. */
feedRouter.get('/:tab/new-count', requireAuth(), validate(newCountSchema), async (req, res) => {
  const { params, query } = validated(res, newCountSchema);
  res
    .set('Cache-Control', 'private, no-store')
    .json({ count: await newPostCount(currentProfile(req).id, params.tab, query.since) });
});
