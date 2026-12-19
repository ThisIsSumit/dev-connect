import { enqueueImageDeletion } from '../jobs/queues.js';
import { type CloudinaryConfig, cloudinaryConfig } from '../lib/cloudinary.js';
import { AppError } from '../lib/errors.js';
import { postImageFolder } from '../lib/post-images.js';
import { imagesNotConfigured, type SignedUpload, signUpload } from './images.service.js';

/** Signs an upload of one image to `posts/<uid>/<random name>`. */
export function createPostImageUpload(
  firebaseUid: string,
  config?: CloudinaryConfig | null,
): SignedUpload {
  return signUpload(postImageFolder(firebaseUid), {}, config);
}

/**
 * Has the worker delete one of the user's uploads (an image removed from the composer before
 * posting). 503 IMAGES_UNAVAILABLE if the job can't be added.
 */
export async function deletePostImage(
  firebaseUid: string,
  name: string,
  config: CloudinaryConfig | null = cloudinaryConfig(),
): Promise<void> {
  if (!config) throw imagesNotConfigured();
  if (!(await enqueueImageDeletion(`${postImageFolder(firebaseUid)}${name}`))) {
    throw new AppError(503, 'IMAGES_UNAVAILABLE', "Couldn't delete the image. Try again.");
  }
}
