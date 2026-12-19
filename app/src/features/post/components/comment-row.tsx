import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Text } from '@/components/ui';
import { formatRelativeTime } from '@/lib/format';
import type { Comment } from '@/lib/types';
import { comment as tokens, feed, spacing, touchTarget } from '@/theme';

export type CommentRowProps = {
  comment: Comment;
  /** Still on its way to the API. */
  sending?: boolean;
  onAuthorPress?: () => void;
};

const avatarSlop = (touchTarget - tokens.avatarSize) / 2;

/** One comment: avatar, then name, @handle · time and the text. Laid out like a PostCard. */
export function CommentRow({ comment, sending = false, onAuthorPress }: CommentRowProps) {
  const { author } = comment;
  return (
    <View style={styles.root}>
      <Pressable
        disabled={!onAuthorPress}
        onPress={onAuthorPress}
        hitSlop={avatarSlop}
        accessibilityRole={onAuthorPress ? 'button' : undefined}
        accessibilityLabel={`${author.name}'s profile`}
      >
        <Avatar name={author.name} uri={author.avatarUrl} size={tokens.avatarSize} />
      </Pressable>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text variant="name" numberOfLines={1} style={styles.name}>
            {author.name}
          </Text>
          <Text variant="handle" color="muted" numberOfLines={1} style={styles.handle}>
            @{author.handle} · {sending ? 'sending…' : formatRelativeTime(comment.createdAt)}
          </Text>
        </View>
        <Text variant="body" color={sending ? 'muted' : 'text'} selectable>
          {comment.body}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    gap: feed.avatarGap,
    paddingHorizontal: spacing[4],
    paddingVertical: tokens.paddingVertical,
  },
  content: { flex: 1, minWidth: 0, gap: tokens.headerGap },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing[1.5] },
  name: { flexShrink: 0, maxWidth: '60%' },
  handle: { flexShrink: 1 },
});
