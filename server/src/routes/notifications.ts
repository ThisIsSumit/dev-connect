import { Router } from 'express';
import { z } from 'zod';

import { currentProfile, requireAuth } from '../middleware/auth.js';
import { validate, validated } from '../middleware/validate.js';
import {
  listNotifications,
  markNotificationsRead,
  NOTIFICATION_FILTERS,
} from '../services/notifications.service.js';

export const notificationsRouter = Router();

const listSchema = {
  query: z.object({
    cursor: z.string().max(200).optional(),
    type: z.enum(NOTIFICATION_FILTERS).optional(),
  }),
};

/** Yours, newest first, 20 at a time: `{ items, nextCursor, unreadCount }`. */
notificationsRouter.get('/', requireAuth(), validate(listSchema), async (req, res) => {
  const { query } = validated(res, listSchema);
  res
    .set('Cache-Control', 'private, no-store')
    .json(await listNotifications(currentProfile(req).id, query));
});

const readSchema = {
  body: z.union(
    [
      z.strictObject({ ids: z.array(z.uuid()).min(1).max(100) }),
      z.strictObject({ all: z.literal(true) }),
    ],
    { error: 'send { ids: [...] } or { all: true }' },
  ),
};

/** Marks some of yours read, or all. 204 even if they already were, or are gone. */
notificationsRouter.post('/read', requireAuth(), validate(readSchema), async (req, res) => {
  const { body } = validated(res, readSchema);
  await markNotificationsRead(currentProfile(req).id, 'ids' in body ? body.ids : 'all');
  res.status(204).end();
});
