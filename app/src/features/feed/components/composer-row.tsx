import { router } from 'expo-router';
import { Code } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Text } from '@/components/ui';
import type { User } from '@/lib/types';
import {
  borderWidth,
  colors,
  composer,
  feed,
  icon,
  opacity,
  radii,
  spacing,
  touchTarget,
} from '@/theme';

export type ComposerRowProps = {
  user: User;
};

const codeSlop = (touchTarget - composer.codeButtonSize) / 2;

/** "Share what you shipped today..." prompt and a code button; both open the composer. */
export function ComposerRow({ user }: ComposerRowProps) {
  const openComposer = () => router.push('/post/new');

  return (
    <View style={styles.root}>
      <Avatar name={user.name} uri={user.avatarUrl} size={composer.avatarSize} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Write a post"
        onPress={openComposer}
        style={({ pressed }) => [styles.prompt, pressed && { opacity: opacity.pressed }]}
      >
        <Text variant="bodySm" color="muted" numberOfLines={1}>
          Share what you shipped today...
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Share a code snippet"
        hitSlop={codeSlop}
        onPress={() => router.push({ pathname: '/post/new', params: { attach: 'code' } })}
        style={({ pressed }) => [styles.code, pressed && { opacity: opacity.pressed }]}
      >
        <Code size={icon.size.xsm} strokeWidth={icon.strokeWidth} color={colors.accent} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: feed.avatarGap,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderBottomWidth: borderWidth,
    borderBottomColor: colors.divider,
  },
  prompt: {
    flex: 1,
    height: composer.promptHeight,
    justifyContent: 'center',
    paddingHorizontal: spacing[4],
    borderRadius: radii.full,
    borderWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  code: {
    width: composer.codeButtonSize,
    height: composer.codeButtonSize,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.full,
    borderWidth,
    borderColor: colors.border,
  },
});
