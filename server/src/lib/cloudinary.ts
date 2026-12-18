import { createHash } from 'node:crypto';

import { env } from './env.js';

/** The Cloudinary account the API signs uploads for. */
export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

/** The configured account, or null when the CLOUDINARY_* keys are unset. */
export function cloudinaryConfig(): CloudinaryConfig | null {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) return null;
  return {
    cloudName: CLOUDINARY_CLOUD_NAME,
    apiKey: CLOUDINARY_API_KEY,
    apiSecret: CLOUDINARY_API_SECRET,
  };
}

/** Upload API base for images, e.g. `https://api.cloudinary.com/v1_1/<cloud>/image`. */
export const cloudinaryImageApi = (cloudName: string) =>
  `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image`;

/**
 * Cloudinary's request signature: the parameters sorted by name as `key=value` joined with `&`,
 * then the API secret appended, SHA-1 in hex. Every parameter the request sends must be signed,
 * except `file`, `api_key`, `cloud_name`, `resource_type` and the signature itself, so a client
 * can't change or add any of them.
 */
export function signCloudinaryParams(
  params: Record<string, string | number>,
  apiSecret: string,
): string {
  const payload = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return createHash('sha1')
    .update(payload + apiSecret)
    .digest('hex');
}
