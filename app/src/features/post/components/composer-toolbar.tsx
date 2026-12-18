import { Code, FolderGit2, Hash, Image as ImageIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { IconButton, Text } from '@/components/ui';
import { borderWidth, colors, postComposer, spacing } from '@/theme';

import { POST_MAX_LENGTH } from '../draft';

export type ComposerToolbarProps = {
  /** Which attachment the draft has; the other attachment buttons are off until it's removed. */
  attachment: 'code' | 'image' | 'repo' | null;
  length: number;
  onCode: () => void;
  onImage: () => void;
  onRepo: () => void;
  onTags: () => void;
};

/** Attach code, an image or a repo, add tags; the character count on the right. */
export function ComposerToolbar({
  attachment,
  length,
  onCode,
  onImage,
  onRepo,
  onTags,
}: ComposerToolbarProps) {
  const left = POST_MAX_LENGTH - length;
  const blocked = (type: 'code' | 'image' | 'repo') => attachment !== null && attachment !== type;
  return (
    <View style={styles.root}>
      <IconButton
        icon={Code}
        accessibilityLabel="Add a code block"
        accessibilityHint={blocked('code') ? 'Remove the current attachment first' : undefined}
        active={attachment === 'code'}
        disabled={blocked('code')}
        onPress={onCode}
      />
      <IconButton
        icon={ImageIcon}
        accessibilityLabel="Attach an image"
        accessibilityHint={blocked('image') ? 'Remove the current attachment first' : undefined}
        active={attachment === 'image'}
        disabled={blocked('image')}
        onPress={onImage}
      />
      <IconButton
        icon={FolderGit2}
        accessibilityLabel="Link a GitHub repository"
        accessibilityHint={blocked('repo') ? 'Remove the current attachment first' : undefined}
        active={attachment === 'repo'}
        disabled={blocked('repo')}
        onPress={onRepo}
      />
      <IconButton icon={Hash} accessibilityLabel="Add tags" onPress={onTags} />
      <Text
        variant="meta"
        color={left <= 0 ? 'danger' : left <= 50 ? 'textSoft' : 'muted'}
        accessibilityLabel={`${length} of ${POST_MAX_LENGTH} characters`}
        style={styles.count}
      >
        {length}/{POST_MAX_LENGTH}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    height: postComposer.toolbarHeight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing[2],
    borderTopWidth: borderWidth,
    borderTopColor: colors.divider,
    backgroundColor: colors.bg,
  },
  count: { marginLeft: 'auto', paddingRight: spacing[2] },
});
