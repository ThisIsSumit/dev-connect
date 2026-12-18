import { Router } from 'express';
import { z } from 'zod';

import { POST_IMAGE_NAME } from '../lib/post-images.js';
import { currentProfile, currentUser, requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rate-limit.js';
import { validate, validated } from '../middleware/validate.js';
import { createPostImageUpload, deletePostImage } from '../services/post-images.service.js';

export const uploadsRouter = Router();

export const UPLOADS_PER_MINUTE = 20;

const limitUploads = rateLimit({
  name: 'post-image-uploads',
  limit: UPLOADS_PER_MINUTE,
  windowSeconds: 60,
  key: (req) => currentProfile(req).id,
});

/**
 * Signs one image upload for the composer: 201 `{ uploadUrl, fields, name }`. The app posts the
 * file and the fields straight to Cloudinary, so image bytes never pass through the API.
 */
uploadsRouter.post('/post-images', requireAuth(), limitUploads, (req, res) => {
  res
    .status(201)
    .set('Cache-Control', 'no-store')
    .json(createPostImageUpload(currentUser(req).uid));
});

const imageParams = {
  params: z.object({ name: z.string().regex(POST_IMAGE_NAME, 'not an upload name') }),
};

/** Deletes an upload the user removed before posting. Only ever in the caller's own folder. */
uploadsRouter.delete(
  '/post-images/:name',
  requireAuth(),
  limitUploads,
  validate(imageParams),
  async (req, res) => {
    const { params } = validated(res, imageParams);
    await deletePostImage(currentUser(req).uid, params.name);
    res.status(204).end();
  },
);
