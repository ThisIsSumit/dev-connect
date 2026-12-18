import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { Message, Repo } from '@/lib/types';
import { chat, colors, spacing } from '@/theme';

import { CodeBlock } from './code-block';
import { RepoCard } from './repo-card';
import { Text } from './text';

export type MessageBubbleProps = {
  message: Message;
  /** Sent by the signed-in user: right-aligned, accent fill, dark text. */
  mine: boolean;
  onRepoPress?: (repo: Repo) => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * One chat message. Text goes in a bubble (theirs surface2, mine accent); a code snippet or shared
 * repo renders below it as a CodeBlock or RepoCard.
 */
export function MessageBubble({ message, mine, onRepoPress, style }: MessageBubbleProps) {
  const { body, code, repo } = message;
  return (
    <View style={[styles.root, mine ? styles.mine : styles.theirs, style]}>
      {body ? (
        <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
          <Text variant="body" color={mine ? 'bg' : 'text'} selectable>
            {body}
          </Text>
        </View>
      ) : null}
      {code ? (
        <CodeBlock
          code={code.code}
          language={code.language}
          filename={code.filename}
          style={styles.rich}
        />
      ) : null}
      {repo ? (
        <RepoCard
          repo={repo}
          onPress={onRepoPress ? () => onRepoPress(repo) : undefined}
          style={styles.rich}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing[1], width: '100%' },
  mine: { alignItems: 'flex-end' },
  theirs: { alignItems: 'flex-start' },
  bubble: {
    maxWidth: chat.bubbleMaxWidth,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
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
  rich: { width: chat.richBubbleWidth },
});
