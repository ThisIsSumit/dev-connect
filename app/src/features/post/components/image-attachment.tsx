import { Image } from 'expo-image';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button, Text } from '@/components/ui';
import {
  borderWidth,
  colors,
  postComposer,
  radii,
  spacing,
  surfaceColors,
  textField,
  typography,
} from '@/theme';

import { ALT_MAX_LENGTH, type ImageUpload } from '../draft';
import { RemoveButton } from './remove-button';

export type ImageAttachmentProps = {
  uri: string;
  aspectRatio: number;
  alt: string;
  upload: ImageUpload;
  onChangeAlt: (alt: string) => void;
  onRetry: () => void;
  onRemove: () => void;
};

/** The picked image, with upload progress along its bottom edge and an alt text field under it. */
export function ImageAttachment({
  uri,
  aspectRatio,
  alt,
  upload,
  onChangeAlt,
  onRetry,
  onRemove,
}: ImageAttachmentProps) {
  const percent = upload.status === 'uploading' ? Math.round(upload.progress * 100) : 100;
  return (
    <View style={styles.root}>
      <View style={styles.frame}>
        <Image
          source={{ uri }}
          accessibilityLabel={alt || 'Attached image'}
          contentFit="cover"
          style={[styles.image, { aspectRatio }]}
        />
        <RemoveButton accessibilityLabel="Remove image" onPress={onRemove} style={styles.remove} />
        {upload.status === 'uploading' ? (
          <>
            <View style={styles.status} accessibilityLiveRegion="polite">
              <Text variant="small" color="text">
                Uploading {percent}%
              </Text>
            </View>
            <View
              style={styles.track}
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              aria-label="Image upload"
            >
              <View style={[styles.fill, { width: `${percent}%` }]} />
            </View>
          </>
        ) : null}
      </View>

      {upload.status === 'error' ? (
        <View style={styles.errorRow}>
          <Text variant="small" color="danger" role="alert" style={styles.errorText}>
            {upload.message}
          </Text>
          <Button label="Retry" variant="secondary" size="sm" onPress={onRetry} />
        </View>
      ) : null}

      <TextInput
        value={alt}
        onChangeText={onChangeAlt}
        placeholder="Describe the image for people who can't see it"
        accessibilityLabel="Image description (alt text)"
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        cursorColor={colors.accent}
        keyboardAppearance="dark"
        maxLength={ALT_MAX_LENGTH}
        style={styles.alt}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing[2] },
  frame: {
    borderRadius: radii.cardSm,
    borderWidth,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  image: { width: '100%' },
  remove: { position: 'absolute', top: spacing[2], right: spacing[2] },
  status: {
    position: 'absolute',
    left: spacing[2],
    bottom: spacing[2] + postComposer.progressHeight,
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[0.5],
    borderRadius: radii.chipSm,
    backgroundColor: surfaceColors.coverButton,
  },
  track: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: postComposer.progressHeight,
    backgroundColor: colors.border,
  },
  fill: { height: '100%', backgroundColor: colors.accent },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  errorText: { flex: 1 },
  alt: {
    minHeight: textField.height,
    paddingHorizontal: spacing[3],
    borderRadius: radii.cardSm,
    borderWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
    fontFamily: typography.caption.fontFamily,
    fontSize: typography.caption.fontSize,
    outlineWidth: 0,
    outlineStyle: 'solid',
  },
});
