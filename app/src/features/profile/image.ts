import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import type { ProfileImageKind } from '@/lib/stores/profile-images';

/** Shape (width / height) and biggest width of what's uploaded. The server caps the size too. */
const TARGET = {
  avatar: { aspect: [1, 1], width: 400 },
  // Taller than the cover strip, which crops it to fit whatever the status bar adds.
  cover: { aspect: [2, 1], width: 1500 },
} as const satisfies Record<ProfileImageKind, { aspect: [number, number]; width: number }>;

/**
 * Opens the photo library for a new profile photo or cover, cut to shape from its middle, shrunk
 * and saved as JPEG (which also drops where it was taken). Null when the user cancels.
 * On web this must run straight from a press, or the browser blocks the file picker.
 */
export async function pickProfileImage(kind: ProfileImageKind): Promise<string | null> {
  const { aspect, width: maxWidth } = TARGET[kind];
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    // Let people choose the part to keep. iOS can only crop squares, so not for its covers.
    allowsEditing: kind === 'avatar' || Platform.OS === 'android',
    aspect: [...aspect],
    shape: kind === 'avatar' ? 'oval' : 'rectangle',
    quality: 1,
    exif: false,
  });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;

  const ratio = aspect[0] / aspect[1];
  const width = Math.floor(Math.min(asset.width, asset.height * ratio));
  const height = Math.floor(Math.min(asset.height, asset.width / ratio));
  const context = ImageManipulator.manipulate(asset.uri).crop({
    originX: Math.floor((asset.width - width) / 2),
    originY: Math.floor((asset.height - height) / 2),
    width,
    height,
  });
  if (width > maxWidth) context.resize({ width: maxWidth });
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  return saved.uri;
}
