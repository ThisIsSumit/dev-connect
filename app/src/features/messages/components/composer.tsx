import { Image } from 'expo-image';
import { ArrowRight, Code, Plus, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton, Text, TextField } from '@/components/ui';
import { CHAT_LIMITS } from '@/lib/chat';
import {
  borderWidth,
  chat,
  colors,
  icon,
  opacity,
  radii,
  spacing,
  touchTarget,
  type ColorToken,
} from '@/theme';

import { CodeEditor } from '../../post/components/code-editor';
import { RemoveButton } from '../../post/components/remove-button';
import { type PickedImage, pickPostImage } from '../../post/image';
import { type CodeLanguage, DEFAULT_LANGUAGE } from '../../post/languages';
import { useRepoPreload } from '../api/messages';
import type { Draft, TypingReporter } from '../api/types';

type Attachment =
  | { type: 'code'; code: string; language: CodeLanguage; filename: string }
  | { type: 'image'; image: PickedImage };

export type ComposerProps = {
  onSend: (draft: Draft) => void;
  typing: TypingReporter;
};

/** Null when there's nothing to send yet. */
function toDraft(text: string, attachment: Attachment | null): Draft | null {
  const caption = text.trim();
  if (attachment?.type === 'code') {
    const { code, language, filename } = attachment;
    if (!code.trim()) return null;
    return {
      content: { type: 'code', code, lang: language, filename: filename.trim(), text: caption },
    };
  }
  if (attachment?.type === 'image') {
    const { uri, width, height } = attachment.image;
    return {
      // Its URL comes with the upload.
      content: { type: 'image', imageUrl: '', aspectRatio: width / height, text: caption },
      localUri: uri,
    };
  }
  return caption ? { content: { type: 'text', text: caption } } : null;
}

/**
 * The bar under a conversation: + picks an image, </> adds a code block, and either waits above
 * the bar with the text as its caption. Put it last inside a KeyboardAvoidingView, like InputBar.
 */
export function Composer({ onSend, typing }: ComposerProps) {
  const [text, setText] = useState('');
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [notice, setNotice] = useState<string>();
  const insets = useSafeAreaInsets();
  const { progress } = useReanimatedKeyboardAnimation();
  const closedPadding = Math.max(insets.bottom, spacing[2]);
  // With the keyboard up, the safe-area inset is under the keyboard; drop it so there's no gap.
  const padding = useAnimatedStyle(() => ({
    paddingBottom: interpolate(progress.get(), [0, 1], [closedPadding, spacing[2]]),
  }));

  useRepoPreload(text);

  const draft = toDraft(text, attachment);
  const codeOpen = attachment?.type === 'code';

  const submit = () => {
    if (!draft) return;
    onSend(draft);
    typing.sent();
    setText('');
    setAttachment(null);
    setNotice(undefined);
  };

  const pickImage = async () => {
    setNotice(undefined);
    try {
      const image = await pickPostImage();
      if (image) setAttachment({ type: 'image', image });
    } catch (error) {
      if (__DEV__) console.warn('Picking an image failed', error);
      setNotice("Couldn't open that image. Try another one.");
    }
  };

  const toggleCode = () =>
    setAttachment((a) => {
      // Closing it by accident shouldn't lose code; the editor has its own remove button.
      if (a?.type === 'code') return a.code.trim() ? a : null;
      return { type: 'code', code: '', language: DEFAULT_LANGUAGE, filename: '' };
    });

  return (
    <Animated.View style={[styles.root, padding]}>
      {attachment?.type === 'code' ? (
        <CodeEditor
          language={attachment.language}
          filename={attachment.filename}
          code={attachment.code}
          maxHeight={chat.attachmentCodeMaxHeight}
          onChange={(changes) => {
            setAttachment((a) => (a?.type === 'code' ? { ...a, ...changes } : a));
            if (changes.code !== undefined) typing.changed(changes.code);
          }}
          onRemove={() => setAttachment(null)}
        />
      ) : null}
      {attachment?.type === 'image' ? (
        <View style={styles.image}>
          <Image
            source={{ uri: attachment.image.uri }}
            accessibilityLabel="Image to send"
            contentFit="cover"
            style={StyleSheet.absoluteFill}
          />
          <RemoveButton
            accessibilityLabel="Remove image"
            onPress={() => setAttachment(null)}
            style={styles.remove}
          />
        </View>
      ) : null}
      {notice ? (
        <Text variant="small" color="muted" role="alert">
          {notice}
        </Text>
      ) : null}

      <View style={styles.bar}>
        <RoundButton
          icon={Plus}
          color="textSoft"
          size={chat.attachButtonSize}
          fill={colors.surface}
          accessibilityLabel="Add an image"
          onPress={() => void pickImage()}
        />
        <TextField
          multiline
          value={text}
          onChangeText={(value) => {
            setText(value);
            typing.changed(value);
          }}
          placeholder="Message"
          accessibilityLabel="Message"
          maxLength={CHAT_LIMITS.text}
          containerStyle={styles.field}
          right={
            <IconButton
              icon={Code}
              iconSize="sm"
              active={codeOpen}
              accessibilityLabel="Add a code block"
              onPress={toggleCode}
              style={styles.code}
            />
          }
        />
        <RoundButton
          icon={ArrowRight}
          color="bg"
          size={chat.sendButtonSize}
          fill={colors.accent}
          accessibilityLabel="Send"
          // It looks the same either way (design/chat.png).
          disabled={!draft}
          onPress={submit}
        />
      </View>
    </Animated.View>
  );
}

function RoundButton({
  icon: Icon,
  color,
  size,
  fill,
  accessibilityLabel,
  disabled = false,
  onPress,
}: {
  icon: LucideIcon;
  color: ColorToken;
  size: number;
  fill: string;
  accessibilityLabel: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={(touchTarget - size) / 2}
      onPress={onPress}
      style={({ pressed }) => [
        styles.round,
        {
          width: size,
          height: size,
          // Lines up with the middle of a one-line field.
          marginBottom: (chat.fieldHeight - size) / 2,
          backgroundColor: fill,
        },
        pressed && { opacity: opacity.pressed },
      ]}
    >
      <Icon size={icon.size.md} strokeWidth={icon.strokeWidth} color={colors[color]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing[2],
    paddingHorizontal: chat.barPadding,
    paddingTop: spacing[2],
    borderTopWidth: borderWidth,
    borderTopColor: colors.divider,
    backgroundColor: colors.bg,
  },
  bar: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing[2] },
  round: { borderRadius: radii.full, alignItems: 'center', justifyContent: 'center' },
  field: {
    flex: 1,
    minHeight: chat.fieldHeight,
    paddingLeft: spacing[4],
    paddingRight: spacing[0],
    // A few lines tall it's a rounded box; fully round would cut into the text.
    borderRadius: chat.fieldHeight / 2,
  },
  code: { alignSelf: 'flex-end', marginVertical: -borderWidth },
  image: {
    alignSelf: 'flex-start',
    height: chat.attachmentImageHeight,
    aspectRatio: 1,
    borderRadius: radii.cardSm,
    borderWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  remove: { position: 'absolute', top: spacing[2], right: spacing[2] },
});
