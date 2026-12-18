import { X } from 'lucide-react-native';
import { type ComponentRef, type RefObject, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Text } from '@/components/ui';
import {
  chipSizes,
  colors,
  icon,
  opacity,
  postComposer,
  radii,
  spacing,
  touchTarget,
  typography,
} from '@/theme';

import { MAX_TAGS, normalizeTag } from '../draft';

export type TagEditorProps = {
  tags: readonly string[];
  onChange: (tags: readonly string[]) => void;
  inputRef: RefObject<ComponentRef<typeof TextInput> | null>;
};

/** Mono #tags, removable, and a field that adds one on space, comma or return. */
export function TagEditor({ tags, onChange, inputRef }: TagEditorProps) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const full = tags.length >= MAX_TAGS;

  const add = (raw: string) => {
    if (!raw.trim()) return;
    const tag = normalizeTag(raw);
    if (!tag) {
      setError('Tags use letters, digits and + # . - (up to 30).');
      return;
    }
    if (!tags.includes(tag)) onChange([...tags, tag]);
    setText('');
    setError(undefined);
  };

  const change = (value: string) => {
    // A space or comma ends the tag.
    const match = /^(.*?)[\s,]+$/.exec(value);
    if (match) add(match[1] ?? '');
    else {
      setText(value);
      setError(undefined);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.row}>
        {tags.map((tag) => (
          <Pressable
            key={tag}
            accessibilityRole="button"
            accessibilityLabel={`Remove tag ${tag}`}
            onPress={() => onChange(tags.filter((t) => t !== tag))}
            hitSlop={(touchTarget - chipSizes.tag.height) / 2}
            style={({ pressed }) => [styles.tag, pressed && { opacity: opacity.pressed }]}
          >
            <Text variant="tag" color="accent">
              #{tag}
            </Text>
            <X size={icon.size.xs} strokeWidth={icon.strokeWidth} color={icon.color} />
          </Pressable>
        ))}
        {full ? null : (
          <TextInput
            ref={inputRef}
            value={text}
            onChangeText={change}
            onSubmitEditing={() => add(text)}
            onBlur={() => add(text)}
            placeholder={tags.length ? '#another' : '#add-a-tag'}
            accessibilityLabel={`Add a tag (${tags.length} of ${MAX_TAGS})`}
            placeholderTextColor={colors.muted}
            selectionColor={colors.accent}
            cursorColor={colors.accent}
            keyboardAppearance="dark"
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            returnKeyType="done"
            submitBehavior="submit"
            maxLength={31}
            style={styles.input}
          />
        )}
      </View>
      {error ? (
        <Text variant="small" color="danger" role="alert">
          {error}
        </Text>
      ) : full ? (
        <Text variant="small" color="muted">
          Up to {MAX_TAGS} tags.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing[1.5] },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing[2] },
  tag: {
    height: chipSizes.tag.height,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
    paddingHorizontal: chipSizes.tag.paddingHorizontal,
    borderRadius: radii.chipSm,
    backgroundColor: colors.surface2,
  },
  input: {
    minWidth: postComposer.tagInputMinWidth,
    height: chipSizes.tag.height,
    padding: 0,
    color: colors.accent,
    fontFamily: typography.tag.fontFamily,
    fontSize: typography.tag.fontSize,
    outlineWidth: 0,
    outlineStyle: 'solid',
  },
});
