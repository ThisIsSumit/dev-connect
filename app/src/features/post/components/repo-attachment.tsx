import { StyleSheet, TextInput, View } from 'react-native';

import { Button, RepoCard, Text } from '@/components/ui';
import { borderWidth, colors, radii, spacing, textField, typography } from '@/theme';

import type { RepoLookup } from '../draft';
import { RemoveButton } from './remove-button';

export type RepoAttachmentProps = {
  input: string;
  lookup: RepoLookup;
  onChangeInput: (text: string) => void;
  onSubmit: () => void;
  onRemove: () => void;
};

/** A GitHub link: typed, looked up by the API, then shown as the feed's repo card. */
export function RepoAttachment({
  input,
  lookup,
  onChangeInput,
  onSubmit,
  onRemove,
}: RepoAttachmentProps) {
  if (lookup.status === 'done') {
    return (
      <View>
        <RepoCard repo={lookup.repo} />
        <RemoveButton
          accessibilityLabel="Remove repository"
          onPress={onRemove}
          style={styles.remove}
        />
      </View>
    );
  }
  return (
    <View style={styles.root}>
      <View style={styles.row}>
        <TextInput
          value={input}
          onChangeText={onChangeInput}
          onSubmitEditing={onSubmit}
          placeholder="github.com/owner/repo"
          accessibilityLabel="GitHub repository"
          placeholderTextColor={colors.muted}
          selectionColor={colors.accent}
          cursorColor={colors.accent}
          keyboardAppearance="dark"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          keyboardType="url"
          returnKeyType="done"
          submitBehavior="submit"
          autoFocus
          aria-invalid={lookup.status === 'error'}
          style={[styles.input, lookup.status === 'error' && styles.invalid]}
        />
        <Button
          label="Add"
          variant="secondary"
          size="sm"
          loading={lookup.status === 'loading'}
          disabled={!input.trim()}
          onPress={onSubmit}
        />
        <RemoveButton accessibilityLabel="Remove repository" onPress={onRemove} />
      </View>
      {lookup.status === 'error' ? (
        <Text variant="small" color="danger" role="alert">
          {lookup.message}
        </Text>
      ) : (
        <Text variant="small" color="muted">
          A public repository. Its description, language and stars come from GitHub.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing[1.5] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  input: {
    flex: 1,
    height: textField.height,
    paddingHorizontal: spacing[3],
    borderRadius: radii.cardSm,
    borderWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
    fontFamily: typography.handleLg.fontFamily,
    fontSize: typography.handleLg.fontSize,
    outlineWidth: 0,
    outlineStyle: 'solid',
  },
  invalid: { borderColor: colors.danger },
  remove: { position: 'absolute', top: spacing[2], right: spacing[2] },
});
