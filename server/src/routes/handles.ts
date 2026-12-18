import { Router } from 'express';
import { z } from 'zod';

import { handleSchema } from '../lib/handles.js';
import { currentUser, requireAuth } from '../middleware/auth.js';
import { validate, validated } from '../middleware/validate.js';
import { checkHandle } from '../services/users.service.js';

export const handlesRouter = Router();

const availability = { params: z.object({ handle: handleSchema }) };

/**
 * Onboarding's live check, for signed-in accounts with or without a profile.
 * 200 { handle, available, reason: 'taken' | 'reserved' | null }; 400 VALIDATION_ERROR when the
 * handle breaks the format rules (the app checks those itself first). Your own handle counts as
 * available, for editing your profile.
 */
handlesRouter.get(
  '/:handle/available',
  requireAuth({ profile: false }),
  validate(availability),
  async (req, res) => {
    const { params } = validated(res, availability);
    const own = currentUser(req).profile?.handle === params.handle;
    const result = own
      ? { handle: params.handle, available: true, reason: null }
      : await checkHandle(params.handle);
    res.set('Cache-Control', 'no-store').json(result);
  },
);
