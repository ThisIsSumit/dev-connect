/** The two images on a profile: the round photo, and the cover behind it. */
export const PROFILE_IMAGE_KINDS = ['avatar', 'cover'] as const;
export type ProfileImageKind = (typeof PROFILE_IMAGE_KINDS)[number];

/** Public IDs are `avatars/<firebase uid>/<name>` and `covers/<firebase uid>/<name>`. */
export const profileImageFolder = (kind: ProfileImageKind, firebaseUid: string) =>
  `${kind}s/${firebaseUid}/`;

/**
 * Applied by Cloudinary as the file comes in, so what's stored is never bigger than this whatever
 * was sent: avatars are square, covers keep their shape.
 */
export const PROFILE_IMAGE_TRANSFORMATION: Record<ProfileImageKind, string> = {
  avatar: 'c_fill,h_400,w_400',
  cover: 'c_limit,h_1500,w_1500',
};
