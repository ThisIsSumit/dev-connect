import { Router } from 'express';

import { currentUser, requireAuth } from '../middleware/auth.js';

export const meRouter = Router();

/**
 * Who the token belongs to. Works before a profile exists (`profile: null`), so the app can tell
 * "signed in, needs onboarding" from "signed in and set up".
 */
meRouter.get('/', requireAuth({ profile: false }), (req, res) => {
  res.set('Cache-Control', 'no-store').json(currentUser(req));
});
