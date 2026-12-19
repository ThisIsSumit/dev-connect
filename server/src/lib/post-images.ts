import { checkImageUrl, type ImageUrlCheck } from './image-urls.js';

/** Where a user's post images live on Cloudinary: public IDs `posts/<firebase uid>/<name>`. */
export const postImageFolder = (firebaseUid: string) => `posts/${firebaseUid}/`;

/** Whether a post may show `url`: only an upload from the poster's own folder. */
export function checkPostImageUrl(
  url: string,
  firebaseUid: string,
  cloudName?: string,
): ImageUrlCheck {
  return checkImageUrl(url, postImageFolder(firebaseUid), cloudName);
}
