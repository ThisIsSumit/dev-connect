import { Router } from 'express';
import { z } from 'zod';

import { UPLOAD_NAME } from '../lib/image-urls.js';
import { PROFILE_IMAGE_KINDS } from '../lib/profile-images.js';
import { currentProfile, currentUser, requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rate-limit.js';
import { validate, validated } from '../middleware/validate.js';
import { createPostImageUpload, deletePostImage } from '../services/post-images.service.js';
import { createProfileImageUpload } from '../services/profile-images.service.js';

export const uploadsRouter = Router();

export const UPLOADS_PER_MINUTE = 20;

const limitUploads = rateLimit({
  name: 'image-uploads',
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
  params: z.object({ name: z.string().regex(UPLOAD_NAME, 'not an upload name') }),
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

const profileImageSchema = { body: z.object({ kind: z.enum(PROFILE_IMAGE_KINDS) }) };

/**
 * Signs an upload of a new profile photo or cover (`{ kind: 'avatar' | 'cover' }`): 201
 * `{ uploadUrl, fields, name }`. The profile shows it once PATCH /users/me has saved its URL.
 */
uploadsRouter.post(
  '/profile-images',
  requireAuth(),
  limitUploads,
  validate(profileImageSchema),
  (req, res) => {
    const { body } = validated(res, profileImageSchema);
    res
      .status(201)
      .set('Cache-Control', 'no-store')
      .json(createProfileImageUpload(body.kind, currentUser(req).uid));
  },
);
