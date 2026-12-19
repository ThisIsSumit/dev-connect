import type { CloudinaryConfig } from '../lib/cloudinary.js';
import { AppError, badRequest } from '../lib/errors.js';
import { checkImageUrl, publicIdOf } from '../lib/image-urls.js';
import { logger } from '../lib/logger.js';
import {
  PROFILE_IMAGE_TRANSFORMATION,
  type ProfileImageKind,
  profileImageFolder,
} from '../lib/profile-images.js';
import { destroyImage, type SignedUpload, signUpload } from './images.service.js';

/** Signs an upload of a new profile photo or cover. PATCH /users/me then puts it on the profile. */
export function createProfileImageUpload(
  kind: ProfileImageKind,
  firebaseUid: string,
  config?: CloudinaryConfig | null,
): SignedUpload {
  const transformation = PROFILE_IMAGE_TRANSFORMATION[kind];
  return signUpload(profileImageFolder(kind, firebaseUid), { transformation }, config);
}

/** 400 IMAGE_URL_INVALID unless `url` is this user's own upload of that kind. */
export function assertOwnProfileImage(
  kind: ProfileImageKind,
  url: string,
  firebaseUid: string,
  cloudName?: string,
): void {
  const check = checkImageUrl(url, profileImageFolder(kind, firebaseUid), cloudName);
  if (check === 'not-configured') {
    throw new AppError(
      503,
      'IMAGES_NOT_CONFIGURED',
      "Image uploads aren't set up on the server yet",
    );
  }
  if (check === 'not-allowed') {
    throw badRequest('Upload the image from the app, then save it', 'IMAGE_URL_INVALID');
  }
}

/** Deletes images no profile shows any more. Best effort: a leftover file is harmless. */
export async function removeProfileImages(
  urls: readonly (string | null | undefined)[],
): Promise<void> {
  await Promise.all(
    urls.map(async (url) => {
      const publicId = url && publicIdOf(url);
      if (!publicId) return;
      try {
        await destroyImage(publicId);
      } catch (err) {
        logger.warn({ err, publicId }, 'An old profile image was not deleted');
      }
    }),
  );
}
