import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { IMAGE_MAX_SIDE } from './draft';

export type PickedImage = { uri: string; width: number; height: number };

/**
 * Opens the photo library for one image, then shrinks it so the longer side is at most
 * IMAGE_MAX_SIDE and re-encodes it as JPEG. Null when the user cancels.
 * On web this must run straight from a press, or the browser blocks the file picker.
 */
export async function pickPostImage(): Promise<PickedImage | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 1,
    exif: false,
  });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;

  const longest = Math.max(asset.width, asset.height);
  const context = ImageManipulator.manipulate(asset.uri);
  if (longest > IMAGE_MAX_SIDE) {
    // Only the longer side; the other follows the aspect ratio. (Leave it out rather than null:
    // the web resizer reads `height: null` as a height of 0.)
    context.resize(
      asset.width >= asset.height ? { width: IMAGE_MAX_SIDE } : { height: IMAGE_MAX_SIDE },
    );
  }
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  return { uri: saved.uri, width: saved.width, height: saved.height };
}
