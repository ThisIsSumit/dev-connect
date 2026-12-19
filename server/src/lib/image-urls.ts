import { env } from './env.js';

/** Upload names the API hands out: 24 random hex characters. */
export const UPLOAD_NAME = /^[a-f0-9]{24}$/;
/** Formats the API lets the app upload. The app sends JPEG; PNG and WebP are allowed too. */
export const UPLOAD_FORMATS = ['jpg', 'png', 'webp'] as const;

export type ImageUrlCheck = 'ok' | 'not-configured' | 'not-allowed';

/** The path under `/image/upload/` of a delivery URL in our account, without its version. */
function uploadPath(url: string, cloudName: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.origin !== 'https://res.cloudinary.com' || parsed.search || parsed.hash) return null;
  const prefix = `/${cloudName}/image/upload/`;
  if (!parsed.pathname.startsWith(prefix)) return null;
  return parsed.pathname.slice(prefix.length).replace(/^v\d+\//, '');
}

/**
 * Whether `url` is a Cloudinary delivery URL of an upload in `folder` (which ends with `/`) of our
 * account, so nobody can save someone else's image, another account's or any other site's.
 * Uploads come back as `https://res.cloudinary.com/<cloud>/image/upload/v<version>/<folder><name>.jpg`.
 * The version is optional; transformations (`w_200,c_fill/…`) aren't accepted.
 */
export function checkImageUrl(
  url: string,
  folder: string,
  cloudName: string | undefined = env.CLOUDINARY_CLOUD_NAME,
): ImageUrlCheck {
  if (!cloudName) return 'not-configured';
  const path = uploadPath(url, cloudName);
  if (!path?.startsWith(folder)) return 'not-allowed';
  const match = /^([^/]+)\.([a-z]+)$/.exec(path.slice(folder.length));
  if (!match?.[1] || !UPLOAD_NAME.test(match[1])) return 'not-allowed';
  if (!(UPLOAD_FORMATS as readonly string[]).includes(match[2] ?? '')) return 'not-allowed';
  return 'ok';
}

/** The public ID (to delete it by) of an image in our account, or null for any other URL. */
export function publicIdOf(
  url: string,
  cloudName: string | undefined = env.CLOUDINARY_CLOUD_NAME,
): string | null {
  if (!cloudName) return null;
  return uploadPath(url, cloudName)?.replace(/\.[a-z]+$/, '') ?? null;
}
