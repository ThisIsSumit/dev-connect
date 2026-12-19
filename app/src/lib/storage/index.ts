import { Platform } from 'react-native';

import { api, ApiError } from '@/lib/api';
import type { ProfileImageKind } from '@/lib/stores/profile-images';

/** What POST /uploads/… returns: a signed upload straight to Cloudinary. */
type SignedUpload = {
  uploadUrl: string;
  /** Form fields, signature included. Sent unchanged, or Cloudinary refuses the upload. */
  fields: Record<string, string>;
  name: string;
};

export type UploadedImage = {
  /** Delivery URL, what posts and profiles store. */
  url: string;
  /** The upload's name, to delete it again. */
  path: string;
};

export type Upload = {
  done: Promise<UploadedImage>;
  cancel: () => void;
};

const UPLOAD_TIMEOUT_MS = 120_000;

/** The parts of Cloudinary's upload response the app reads. */
type CloudinaryResponse = { secure_url?: unknown; error?: { message?: unknown } };

const uploadFailed = (message: string, cause?: unknown) =>
  // Not status 0: errorMessage() would then say DevConnect itself is unreachable.
  new ApiError(502, 'UPLOAD_FAILED', message, { cause });

/** The image as multipart form data: native sends the file by URI, the web needs its bytes. */
async function appendFile(form: FormData, localUri: string): Promise<void> {
  if (Platform.OS === 'web') {
    form.append('file', await (await fetch(localUri)).blob(), 'image.jpg');
  } else {
    // React Native's FormData reads `{ uri, name, type }` file parts from disk.
    form.append('file', {
      uri: localUri,
      name: 'image.jpg',
      type: 'image/jpeg',
    } as unknown as Blob);
  }
}

/**
 * Uploads a local image to Cloudinary. The API signs the upload into the user's own folder (the
 * only place it accepts their images from), then the file goes straight to Cloudinary.
 * XMLHttpRequest rather than fetch, for upload progress. `onProgress` gets 0–1.
 */
function uploadImage(
  sign: () => Promise<SignedUpload>,
  localUri: string,
  onProgress?: (fraction: number) => void,
): Upload {
  let cancelled = false;
  let request: XMLHttpRequest | undefined;
  const done = (async () => {
    const signed = await sign();
    if (cancelled) throw new Error('Upload cancelled');

    const form = new FormData();
    for (const [key, value] of Object.entries(signed.fields)) form.append(key, value);
    await appendFile(form, localUri);
    if (cancelled) throw new Error('Upload cancelled');

    const url = await new Promise<string>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      request = xhr;
      xhr.open('POST', signed.uploadUrl);
      xhr.timeout = UPLOAD_TIMEOUT_MS;
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) onProgress?.(event.loaded / event.total);
      };
      xhr.onload = () => {
        let body: CloudinaryResponse | null = null;
        try {
          body = JSON.parse(xhr.responseText) as CloudinaryResponse;
        } catch {
          // Not JSON: handled as a failure below.
        }
        if (xhr.status >= 200 && xhr.status < 300 && typeof body?.secure_url === 'string') {
          resolve(body.secure_url);
          return;
        }
        if (__DEV__)
          console.warn('Cloudinary refused the upload', xhr.status, body?.error?.message);
        reject(uploadFailed("The image couldn't be uploaded. Try again."));
      };
      xhr.onerror = () =>
        reject(uploadFailed("Couldn't upload the image. Check your connection and try again."));
      xhr.ontimeout = () => reject(uploadFailed('The upload took too long. Try again.'));
      xhr.onabort = () => reject(new Error('Upload cancelled'));
      xhr.send(form);
    });
    return { url, path: signed.name };
  })();
  return {
    done,
    cancel: () => {
      cancelled = true;
      request?.abort();
    },
  };
}

/** Uploads an image for a post or a chat message. */
export const uploadPostImage = (localUri: string, onProgress: (fraction: number) => void) =>
  uploadImage(() => api.post<SignedUpload>('/uploads/post-images'), localUri, onProgress);

/** Uploads a new profile photo or cover. PATCH /users/me then puts it on the profile. */
export const uploadProfileImage = (kind: ProfileImageKind, localUri: string) =>
  uploadImage(() => api.post<SignedUpload>('/uploads/profile-images', { kind }), localUri);

/** Removes an upload that won't be posted. Best effort: a leftover file is harmless. */
export async function deletePostImage(name: string): Promise<void> {
  try {
    await api.delete(`/uploads/post-images/${encodeURIComponent(name)}`);
  } catch (error) {
    if (__DEV__) console.warn('Deleting an unused upload failed', error);
  }
}
