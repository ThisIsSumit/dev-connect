import { randomBytes } from 'node:crypto';

import {
  type CloudinaryConfig,
  cloudinaryConfig,
  cloudinaryImageApi,
  signCloudinaryParams,
} from '../lib/cloudinary.js';
import { AppError } from '../lib/errors.js';
import { UPLOAD_FORMATS } from '../lib/image-urls.js';
import { logger } from '../lib/logger.js';

const TIMEOUT_MS = 10_000;

/** A signed, single-file upload the app sends straight to Cloudinary. */
export interface SignedUpload {
  /** POST the file here as multipart form data, with every field below. */
  uploadUrl: string;
  /** The upload's form fields, signature included. Send them unchanged. */
  fields: Record<string, string>;
  /** The upload's random name, the last part of its public ID. */
  name: string;
}

const notConfigured = () =>
  new AppError(503, 'IMAGES_NOT_CONFIGURED', "Image uploads aren't set up on the server yet");

const unixSeconds = () => Math.floor(Date.now() / 1000);

/**
 * Signs an upload of one image to `<folder><random name>`, optionally changed by Cloudinary as it
 * comes in. Cloudinary refuses the upload if any field changes, and the signature expires after an
 * hour. 503 IMAGES_NOT_CONFIGURED without an account.
 */
export function signUpload(
  folder: string,
  options: { transformation?: string } = {},
  config: CloudinaryConfig | null = cloudinaryConfig(),
): SignedUpload {
  if (!config) throw notConfigured();
  const name = randomBytes(12).toString('hex');
  const params = {
    public_id: `${folder}${name}`,
    allowed_formats: UPLOAD_FORMATS.join(','),
    ...(options.transformation ? { transformation: options.transformation } : {}),
    timestamp: String(unixSeconds()),
  };
  return {
    uploadUrl: `${cloudinaryImageApi(config.cloudName)}/upload`,
    fields: {
      ...params,
      api_key: config.apiKey,
      signature: signCloudinaryParams(params, config.apiSecret),
    },
    name,
  };
}

/**
 * Deletes an image by its public ID. Already-deleted images count as deleted. 502
 * IMAGES_UNAVAILABLE if Cloudinary can't be reached.
 */
export async function destroyImage(
  publicId: string,
  config: CloudinaryConfig | null = cloudinaryConfig(),
): Promise<void> {
  if (!config) throw notConfigured();
  const params = {
    public_id: publicId,
    invalidate: 'true',
    timestamp: String(unixSeconds()),
  };
  const body = new URLSearchParams({
    ...params,
    api_key: config.apiKey,
    signature: signCloudinaryParams(params, config.apiSecret),
  });

  const unavailable = (cause?: unknown) =>
    new AppError(502, 'IMAGES_UNAVAILABLE', "Couldn't reach the image service. Try again.", {
      cause,
    });
  let response: Response;
  try {
    response = await fetch(`${cloudinaryImageApi(config.cloudName)}/destroy`, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    logger.warn({ err }, 'Cloudinary delete: request failed');
    throw unavailable(err);
  }
  const result = (await response.json().catch(() => null)) as { result?: string } | null;
  if (!response.ok || (result?.result !== 'ok' && result?.result !== 'not found')) {
    logger.warn({ status: response.status, result: result?.result }, 'Cloudinary delete failed');
    throw unavailable();
  }
}
