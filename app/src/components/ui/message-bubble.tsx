import { Image } from 'expo-image';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { formatCount } from '@/lib/format';
import type { Message, Repo } from '@/lib/types';
import { borderWidth, chat, colors, opacity, radii, spacing, surfaceColors } from '@/theme';

import { CodeBlock } from './code-block';
import { Text } from './text';

export type MessageBubbleProps = {
  message: Message;
  /** Sent by the signed-in user: right-aligned, accent fill, dark text. */
  mine: boolean;
  onRepoPress?: (repo: Repo) => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * One chat message (design/chat.png). Text goes in a bubble (theirs surface2, mine accent). A code
 * snippet or an image sits below its caption; a repository card goes inside the bubble with it.
 */
export function MessageBubble({ message, mine, onRepoPress, style }: MessageBubbleProps) {
  const { body, code, repo, image } = message;
  return (
    <View style={[styles.root, mine ? styles.mine : styles.theirs, style]}>
      {body || repo ? (
        <View
          style={[
            styles.bubble,
            mine ? styles.bubbleMine : styles.bubbleTheirs,
            repo && styles.repoBubble,
          ]}
        >
          {body ? (
            <Text variant="body" color={mine ? 'bg' : 'text'} selectable>
              {body}
            </Text>
          ) : null}
          {repo ? (
            <RepoInBubble repo={repo} onPress={onRepoPress && (() => onRepoPress(repo))} />
          ) : null}
        </View>
      ) : null}
      {code ? (
        <CodeBlock
          code={code.code}
          language={code.language}
          filename={code.filename}
          copyable={false}
          style={[styles.code, mine && styles.codeMine]}
        />
      ) : null}
      {image ? (
        <Image
          source={{ uri: image.uri }}
          accessibilityLabel={body ? `Image: ${body}` : 'Image'}
          contentFit="cover"
          style={[styles.image, { aspectRatio: shownRatio(image.aspectRatio) }]}
        />
      ) : null}
    </View>
  );
}

const shownRatio = (ratio = 1) =>
  Math.min(chat.imageRatio.max, Math.max(chat.imageRatio.min, ratio));

/** Smaller than RepoCard: owner/name, then "TypeScript · ★ 640". */
function RepoInBubble({ repo, onPress }: { repo: Repo; onPress?: () => void }) {
  const { owner, name, language, stars } = repo;
  return (
    <Pressable
      accessibilityRole={onPress ? 'link' : undefined}
      accessibilityLabel={[`Repository ${owner}/${name}`, language, `${stars} stars`]
        .filter(Boolean)
        .join(', ')}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.repo, pressed && { opacity: opacity.pressed }]}
    >
      <Text variant="repo" numberOfLines={1}>
        {owner}/{name}
      </Text>
      <Text variant="small" color="muted" numberOfLines={1}>
        {language ? `${language} · ` : ''}★ {formatCount(stars)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { gap: chat.gap, width: '100%' },
  mine: { alignItems: 'flex-end' },
  theirs: { alignItems: 'flex-start' },
  bubble: {
    maxWidth: chat.bubbleMaxWidth,
    paddingHorizontal: spacing[3],
    paddingVertical: chat.bubblePaddingVertical,
    borderRadius: chat.bubbleRadius,
  },
  bubbleMine: {
    backgroundColor: colors.accent,
    borderBottomRightRadius: chat.bubbleTailRadius,
  },
  bubbleTheirs: {
    backgroundColor: colors.surface2,
    borderBottomLeftRadius: chat.bubbleTailRadius,
  },
  repoBubble: {
    width: chat.richBubbleWidth,
    gap: spacing[2.5],
    paddingBottom: spacing[2.5],
  },
  repo: {
    gap: spacing[0.5],
    padding: spacing[2.5],
    borderWidth,
    borderColor: colors.border,
    borderRadius: radii.cardSm,
    backgroundColor: colors.bg,
  },
  code: { width: chat.richBubbleWidth, borderRadius: radii.card },
  codeMine: { borderColor: surfaceColors.myCodeBorder },
  image: {
    width: chat.richBubbleWidth,
    borderRadius: radii.card,
    borderWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
