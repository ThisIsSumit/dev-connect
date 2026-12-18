import { env } from './env.js';

/** Where a user's post images live on Cloudinary: public IDs `posts/<firebase uid>/<name>`. */
export const postImageFolder = (firebaseUid: string) => `posts/${firebaseUid}/`;

/** Upload names the API hands out: 24 random hex characters. */
export const POST_IMAGE_NAME = /^[a-f0-9]{24}$/;
/** Formats the API lets the app upload. The app sends JPEG; PNG and WebP are allowed too. */
export const POST_IMAGE_FORMATS = ['jpg', 'png', 'webp'] as const;

export type ImageUrlCheck = 'ok' | 'not-configured' | 'not-allowed';

/**
 * Whether `url` is a Cloudinary delivery URL of an upload in the poster's own folder of our
 * account, so a post can't point at someone else's image, another account or any other site.
 * Uploads come back as `https://res.cloudinary.com/<cloud>/image/upload/v<version>/posts/<uid>/<name>.jpg`.
 */
export function checkPostImageUrl(
  url: string,
  firebaseUid: string,
  cloudName: string | undefined = env.CLOUDINARY_CLOUD_NAME,
): ImageUrlCheck {
  if (!cloudName) return 'not-configured';
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return 'not-allowed';
  }
  if (parsed.origin !== 'https://res.cloudinary.com' || parsed.search || parsed.hash) {
    return 'not-allowed';
  }

  const prefix = `/${cloudName}/image/upload/`;
  if (!parsed.pathname.startsWith(prefix)) return 'not-allowed';
  // The version segment is optional; transformations (`w_200,c_fill/…`) aren't accepted.
  const publicPath = parsed.pathname.slice(prefix.length).replace(/^v\d+\//, '');
  const folder = postImageFolder(firebaseUid);
  if (!publicPath.startsWith(folder)) return 'not-allowed';
  const match = /^([^/]+)\.([a-z]+)$/.exec(publicPath.slice(folder.length));
  if (!match?.[1] || !POST_IMAGE_NAME.test(match[1])) return 'not-allowed';
  if (!(POST_IMAGE_FORMATS as readonly string[]).includes(match[2] ?? '')) return 'not-allowed';
  return 'ok';
}
