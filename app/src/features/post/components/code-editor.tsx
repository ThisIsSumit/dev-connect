import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Chip } from '@/components/ui';
import { borderWidth, codeBlock, colors, postComposer, radii, spacing, typography } from '@/theme';

import { CODE_MAX_LENGTH, FILENAME_MAX_LENGTH } from '../draft';
import { CODE_LANGUAGES, type CodeLanguage, languageLabel } from '../languages';
import { RemoveButton } from './remove-button';

export type CodeEditorProps = {
  language: CodeLanguage;
  filename: string;
  code: string;
  /** How tall the code can get before it scrolls. */
  maxHeight?: number;
  onChange: (changes: { language?: CodeLanguage; filename?: string; code?: string }) => void;
  onRemove: () => void;
};

const extensionOf = (id: CodeLanguage) => CODE_LANGUAGES.find((l) => l.id === id)?.extension;

/**
 * The code block, editable: a filename bar like the feed's CodeBlock, the language as a row of
 * chips, and a mono editor (no autocorrect, no capitals).
 */
export function CodeEditor({
  language,
  filename,
  code,
  maxHeight = postComposer.codeMaxHeight,
  onChange,
  onRemove,
}: CodeEditorProps) {
  return (
    <View style={styles.root}>
      <View style={styles.bar}>
        <TextInput
          value={filename}
          onChangeText={(text) => onChange({ filename: text })}
          placeholder={`snippet.${extensionOf(language) ?? 'txt'}`}
          accessibilityLabel="File name (optional)"
          placeholderTextColor={colors.muted}
          selectionColor={colors.accent}
          cursorColor={colors.accent}
          keyboardAppearance="dark"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          maxLength={FILENAME_MAX_LENGTH}
          style={[styles.input, styles.filename]}
        />
        <RemoveButton accessibilityLabel="Remove code block" onPress={onRemove} />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.languages}
        accessibilityRole="radiogroup"
        accessibilityLabel="Language"
      >
        {CODE_LANGUAGES.map((l) => (
          <Chip
            key={l.id}
            variant="filter"
            label={l.label}
            selected={l.id === language}
            onPress={() => onChange({ language: l.id })}
          />
        ))}
      </ScrollView>

      <TextInput
        value={code}
        onChangeText={(text) => onChange({ code: text })}
        placeholder={`Paste or type ${languageLabel(language)}`}
        accessibilityLabel={`${languageLabel(language)} code`}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        cursorColor={colors.accent}
        keyboardAppearance="dark"
        multiline
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        autoComplete="off"
        maxLength={CODE_MAX_LENGTH}
        textAlignVertical="top"
        style={[styles.input, styles.code, { maxHeight }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    borderWidth,
    borderColor: colors.border,
    borderRadius: radii.cardSm,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    paddingLeft: spacing[3],
    paddingRight: spacing[1.5],
    paddingVertical: spacing[1.5],
    borderBottomWidth: borderWidth,
    borderBottomColor: colors.border,
  },
  input: {
    color: colors.textSoft,
    padding: 0,
    // Web: the card's border is enough; no browser focus ring.
    outlineWidth: 0,
    outlineStyle: 'solid',
  },
  filename: {
    flex: 1,
    fontFamily: typography.codeMeta.fontFamily,
    fontSize: typography.codeMeta.fontSize,
    lineHeight: typography.codeMeta.lineHeight,
    minHeight: codeBlock.barHeight,
  },
  languages: {
    gap: spacing[2],
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2.5],
    borderBottomWidth: borderWidth,
    borderBottomColor: colors.border,
  },
  code: {
    minHeight: postComposer.codeMinHeight,
    paddingHorizontal: spacing[3],
    paddingVertical: codeBlock.paddingVertical,
    fontFamily: typography.code.fontFamily,
    fontSize: typography.code.fontSize,
    lineHeight: typography.code.lineHeight,
  },
});
