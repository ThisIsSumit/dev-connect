import type { CloudinaryConfig } from '../lib/cloudinary.js';
import { postImageFolder } from '../lib/post-images.js';
import { destroyImage, type SignedUpload, signUpload } from './images.service.js';

/** Signs an upload of one image to `posts/<uid>/<random name>`. */
export function createPostImageUpload(
  firebaseUid: string,
  config?: CloudinaryConfig | null,
): SignedUpload {
  return signUpload(postImageFolder(firebaseUid), {}, config);
}

/** Deletes one of the user's uploads (an image removed from the composer before posting). */
export function deletePostImage(
  firebaseUid: string,
  name: string,
  config?: CloudinaryConfig | null,
): Promise<void> {
  return destroyImage(`${postImageFolder(firebaseUid)}${name}`, config);
}
