import { Router } from 'express';
import { z } from 'zod';

import { currentProfile, currentUser, requireAuth } from '../middleware/auth.js';
import { validate, validated } from '../middleware/validate.js';
import { listBookmarks } from '../services/post-engagement.service.js';

export const meRouter = Router();

/**
 * Who the token belongs to. Works before a profile exists (`profile: null`), so the app can tell
 * "signed in, needs onboarding" from "signed in and set up".
 */
meRouter.get('/', requireAuth({ profile: false }), (req, res) => {
  res.set('Cache-Control', 'no-store').json(currentUser(req));
});

const pageSchema = { query: z.object({ cursor: z.string().max(300).optional() }) };

/** Your saved posts, most recently saved first, 20 a page: `{ items, nextCursor }`. */
meRouter.get('/bookmarks', requireAuth(), validate(pageSchema), async (req, res) => {
  const { query } = validated(res, pageSchema);
  res
    .set('Cache-Control', 'private, no-store')
    .json(await listBookmarks(currentProfile(req).id, { cursor: query.cursor }));
});
