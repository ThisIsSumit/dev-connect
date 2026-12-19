import { Expo } from 'expo-server-sdk';
import { Router } from 'express';
import { z } from 'zod';

import { currentProfile, requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rate-limit.js';
import { validate, validated } from '../middleware/validate.js';
import { DEVICE_PLATFORMS, removeDevice, saveDevice } from '../services/devices.service.js';

export const devicesRouter = Router();

const tokenSchema = z
  .string()
  .max(200)
  .refine((token) => Expo.isExpoPushToken(token), 'must be an Expo push token');

const limit = rateLimit({
  name: 'devices',
  limit: 30,
  windowSeconds: 60,
  key: (req) => currentProfile(req).id,
});

const saveSchema = {
  body: z.strictObject({ token: tokenSchema, platform: z.enum(DEVICE_PLATFORMS) }),
};

/** Sends your push notifications to this phone. Safe to repeat. */
devicesRouter.post('/', requireAuth(), limit, validate(saveSchema), async (req, res) => {
  const { body } = validated(res, saveSchema);
  await saveDevice(currentProfile(req).id, body);
  res.status(204).end();
});

const removeSchema = { params: z.object({ token: tokenSchema }) };

/** Stops them, when you sign out. 204 even if it wasn't there. */
devicesRouter.delete('/:token', requireAuth(), limit, validate(removeSchema), async (req, res) => {
  const { params } = validated(res, removeSchema);
  await removeDevice(currentProfile(req).id, params.token);
  res.status(204).end();
});
