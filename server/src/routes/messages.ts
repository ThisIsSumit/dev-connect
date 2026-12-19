import { type Request, Router } from 'express';
import { z } from 'zod';

import { bearerToken, currentProfile, currentUser, requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rate-limit.js';
import { validate, validated } from '../middleware/validate.js';
import { announceMessage, setChatOpen } from '../services/message-push.service.js';
import { MUTED_CHATS_MAX, saveMutedChats } from '../services/settings.service.js';

/** Chat itself is in Firestore. These are what the API needs to push messages. */
export const messagesRouter = Router();

/** Two Firebase uids joined by `_` (app/src/lib/chat/model.ts). */
const conversationId = z.string().regex(/^[A-Za-z0-9]{1,128}_[A-Za-z0-9]{1,128}$/);
const messageId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);

const limit = (name: string) =>
  rateLimit({
    name: `messages-${name}`,
    limit: 60,
    windowSeconds: 60,
    key: (req: Request) => currentProfile(req).id,
  });

const mutedSchema = {
  body: z.strictObject({ conversationIds: z.array(conversationId).max(MUTED_CHATS_MAX) }),
};

/** Your muted conversations, all of them. They don't push. */
messagesRouter.put(
  '/muted',
  requireAuth(),
  limit('muted'),
  validate(mutedSchema),
  async (req, res) => {
    const { body } = validated(res, mutedSchema);
    await saveMutedChats(currentProfile(req).id, body.conversationIds);
    res.status(204).end();
  },
);

const sentSchema = {
  params: z.object({ conversationId }),
  body: z.strictObject({ messageId }),
};

/** You sent this message: push it to the other person. Safe to repeat. */
messagesRouter.post(
  '/:conversationId/sent',
  requireAuth(),
  limit('sent'),
  validate(sentSchema),
  async (req, res) => {
    const { params, body } = validated(res, sentSchema);
    const sender = {
      uid: currentUser(req).uid,
      id: currentProfile(req).id,
      idToken: bearerToken(req) ?? '',
    };
    await announceMessage(sender, params.conversationId, body.messageId);
    res.status(204).end();
  },
);

const openSchema = { params: z.object({ conversationId }) };

/** You have this chat on screen, so it needn't push to you. Repeat it while that's so. */
messagesRouter.put(
  '/:conversationId/open',
  requireAuth(),
  limit('open'),
  validate(openSchema),
  async (req, res) => {
    const { params } = validated(res, openSchema);
    await setChatOpen(currentUser(req).uid, params.conversationId, true);
    res.status(204).end();
  },
);

/** You left it. */
messagesRouter.delete(
  '/:conversationId/open',
  requireAuth(),
  limit('open'),
  validate(openSchema),
  async (req, res) => {
    const { params } = validated(res, openSchema);
    await setChatOpen(currentUser(req).uid, params.conversationId, false);
    res.status(204).end();
  },
);
