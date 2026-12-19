import { Bell, BellOff } from 'lucide-react-native';
import { useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';

import { ListRow, showToast, Text } from '@/components/ui';
import { formatRelativeTime } from '@/lib/format';
import type { Conversation } from '@/lib/types';
import { badgeSizes, chat, colors, icon, opacity, radii, spacing } from '@/theme';

import { setConversationMuted, useHasUnsent, usePresence } from '../api/messages';
import { useIsTyping } from '../api/typing';

const WITHOUT_TEXT = {
  text: '',
  code: 'Shared a code snippet',
  repo: 'Shared a repository',
  image: 'Sent an image',
} as const;

/** A click this soon after a swipe is the end of the swipe. */
const SWIPE_CLICK_MS = 300;

function preview({ lastMessage, participant }: Conversation): string {
  const { type, text, senderId } = lastMessage;
  const said = text || WITHOUT_TEXT[type];
  // Theirs or yours: in a conversation of two, whoever it isn't from is the other one.
  const theirs = senderId === participant.id || senderId === participant.uid;
  return theirs ? said : `You: ${said}`;
}

export function ConversationRow({
  conversation,
  onPress,
}: {
  conversation: Conversation;
  onPress: () => void;
}) {
  const { id, participant, unreadCount, updatedAt, muted = false } = conversation;
  const { online } = usePresence(participant);
  const typingNow = useIsTyping(conversation.typingAt);
  const isTyping = conversation.isTyping || typingNow;
  const unsent = useHasUnsent(id);
  const unread = unreadCount > 0;
  const muteLabel = muted ? 'Unmute' : 'Mute';

  // Tapping a row that's swiped open closes it. On the web the swipe itself ends in a click too.
  const swipeable = useRef<SwipeableMethods>(null);
  const swipe = useRef({ open: false, endedAt: 0 });
  const press = () => {
    if (Date.now() - swipe.current.endedAt < SWIPE_CLICK_MS) return;
    if (swipe.current.open) swipeable.current?.close();
    else onPress();
  };

  const toggleMute = () => {
    setConversationMuted(id, !muted);
    showToast(muted ? `Unmuted ${participant.name}` : `Muted ${participant.name}`);
  };

  return (
    <Swipeable
      ref={swipeable}
      onSwipeableWillOpen={() => {
        swipe.current = { open: true, endedAt: Date.now() };
      }}
      onSwipeableWillClose={() => {
        swipe.current = { open: false, endedAt: Date.now() };
      }}
      friction={2}
      overshootRight={false}
      renderRightActions={(_progress, _translation, { close }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${muteLabel} ${participant.name}`}
          onPress={() => {
            close();
            toggleMute();
          }}
          style={({ pressed }) => [styles.mute, pressed && { opacity: opacity.pressed }]}
        >
          <MuteIcon muted={!muted} size={icon.size.md} color={colors.text} />
          <Text variant="small">{muteLabel}</Text>
        </Pressable>
      )}
    >
      <ListRow
        avatar={{ name: participant.name, uri: participant.avatarUrl, online }}
        title={participant.name}
        subtitle={isTyping ? 'typing…' : unsent ? 'Message not sent' : preview(conversation)}
        subtitleColor={isTyping ? 'accent' : unread && !muted ? 'text' : 'muted'}
        onPress={press}
        accessibilityAction={{ label: muteLabel, onAction: toggleMute }}
        style={styles.row}
        right={
          <View style={styles.right}>
            <View style={styles.time}>
              {muted ? (
                <View accessible accessibilityRole="image" accessibilityLabel="Muted">
                  <MuteIcon muted size={icon.size.xs} color={icon.color} />
                </View>
              ) : null}
              <Text variant="meta" color={unread && !muted ? 'accent' : 'muted'}>
                {formatRelativeTime(updatedAt)}
              </Text>
            </View>
            {unread ? (
              <View
                style={[styles.count, muted && styles.countMuted]}
                accessibilityLabel={`${unreadCount} unread`}
              >
                <Text variant="badge" color="bg">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </Text>
              </View>
            ) : (
              <View style={styles.countPlaceholder} />
            )}
          </View>
        }
      />
    </Swipeable>
  );
}

function MuteIcon({ muted, size, color }: { muted: boolean; size: number; color: string }) {
  const Icon = muted ? BellOff : Bell;
  return <Icon size={size} strokeWidth={icon.strokeWidth} color={color} />;
}

const styles = StyleSheet.create({
  // Covers the Mute button until the row is swiped aside.
  row: { backgroundColor: colors.bg },
  mute: {
    width: chat.swipeActionWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[1],
    backgroundColor: colors.surface2,
  },
  right: { alignItems: 'flex-end', gap: spacing[1] },
  time: { flexDirection: 'row', alignItems: 'center', gap: spacing[1] },
  count: {
    minWidth: badgeSizes.count + spacing[0.5],
    height: badgeSizes.count + spacing[0.5],
    paddingHorizontal: spacing[1],
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  countMuted: { backgroundColor: colors.muted },
  countPlaceholder: { height: badgeSizes.count + spacing[0.5] },
});
