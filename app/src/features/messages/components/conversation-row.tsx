import { StyleSheet, View } from 'react-native';

import { ListRow, Text } from '@/components/ui';
import { formatRelativeTime } from '@/lib/format';
import type { Conversation } from '@/lib/types';
import { badgeSizes, colors, radii, spacing } from '@/theme';

import { useCurrentUser } from '../../profile/api/profile';

function preview(c: Conversation, myId: string | undefined): string {
  if (c.isTyping) return 'typing…';
  const m = c.lastMessage;
  const text = m.body || (m.code ? 'Shared a code snippet' : m.repo ? 'Shared a repository' : '');
  return m.senderId === myId ? `You: ${text}` : text;
}

export function ConversationRow({
  conversation,
  onPress,
}: {
  conversation: Conversation;
  onPress: () => void;
}) {
  const { participant, unreadCount, updatedAt } = conversation;
  const unread = unreadCount > 0;
  const myId = useCurrentUser().data?.id;
  return (
    <ListRow
      avatar={{ name: participant.name, online: participant.online }}
      title={participant.name}
      subtitle={preview(conversation, myId)}
      subtitleColor={conversation.isTyping ? 'accent' : unread ? 'text' : 'muted'}
      onPress={onPress}
      right={
        <View style={styles.right}>
          <Text variant="meta" color={unread ? 'accent' : 'muted'}>
            {formatRelativeTime(updatedAt)}
          </Text>
          {unread ? (
            <View style={styles.count} accessibilityLabel={`${unreadCount} unread`}>
              <Text variant="badge" color="bg">
                {unreadCount}
              </Text>
            </View>
          ) : (
            <View style={styles.countPlaceholder} />
          )}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  right: { alignItems: 'flex-end', gap: spacing[1] },
  count: {
    minWidth: badgeSizes.count + spacing[0.5],
    height: badgeSizes.count + spacing[0.5],
    paddingHorizontal: spacing[1],
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  countPlaceholder: { height: badgeSizes.count + spacing[0.5] },
});
