import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { Info } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';

import {
  Avatar,
  HeaderBar,
  IconButton,
  MessageBubble,
  QueryState,
  Screen,
  Text,
  TypingIndicator,
} from '@/components/ui';
import { formatLastSeen } from '@/lib/format';
import type { Message } from '@/lib/types';
import { chat as tokens, colors, opacity, spacing } from '@/theme';

import {
  useChat,
  useMarkRead,
  usePresence,
  useSender,
  useThread,
  useTypingReporter,
} from '../api/messages';
import type { Chat } from '../api/types';
import { Composer } from '../components/composer';
import { UnsentRow } from '../components/unsent-row';
import { type ThreadRow, threadRows } from '../thread-rows';

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { chat, status, error, retry } = useChat(id);

  if (chat) return <Conversation key={id} chat={chat} />;
  return (
    <Screen>
      <HeaderBar title="Chat" />
      {chat === null ? (
        <Text variant="body" color="muted" align="center" style={styles.note}>
          This conversation was not found.
        </Text>
      ) : (
        <QueryState
          status={status === 'error' ? 'error' : 'pending'}
          error={error}
          onRetry={retry}
        />
      )}
    </Screen>
  );
}

function Conversation({ chat }: { chat: Chat }) {
  const { participant } = chat;
  const thread = useThread(chat.id);
  const sender = useSender(chat);
  const typing = useTypingReporter(chat);
  const { list, onScroll, onLayout } = useFollowNewest(chat, thread.messages);

  useMarkRead(chat);

  const rows = threadRows({ ...chat, messages: thread.messages, hasOlder: thread.hasOlder });

  return (
    <Screen edges={['top', 'left', 'right']}>
      <ChatHeader chat={chat} />
      <KeyboardAvoidingView behavior="padding" automaticOffset style={styles.fill}>
        {rows.length > 0 ? (
          <View style={styles.fill}>
            <FlashList
              ref={list}
              data={rows}
              // Opens at the newest message. Older ones added above don't move what's on screen.
              initialScrollIndex={rows.length - 1}
              keyExtractor={(row) => row.key}
              getItemType={(row) => row.type}
              keyboardDismissMode="interactive"
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.list}
              onLayout={onLayout}
              onScroll={onScroll}
              onStartReached={thread.loadOlder}
              onStartReachedThreshold={0.5}
              renderItem={({ item }) => (
                <Row
                  row={item}
                  name={participant.name}
                  onRetry={sender.retry}
                  onDiscard={sender.discard}
                />
              )}
            />
            {thread.loadingOlder ? (
              // Over the list, so it doesn't push the messages down while it shows.
              <View style={styles.older} accessibilityLabel="Loading older messages">
                <ActivityIndicator color={colors.accent} />
              </View>
            ) : null}
          </View>
        ) : (
          <View style={styles.fill}>
            {thread.status === 'success' ? (
              <Text variant="body" color="muted" align="center" style={styles.note}>
                No messages yet. Say hello to {participant.name}.
              </Text>
            ) : (
              <QueryState status={thread.status} error={thread.error} onRetry={thread.retry} />
            )}
          </View>
        )}
        {participant.handle ? (
          <Composer onSend={sender.send} typing={typing} />
        ) : (
          <Text variant="caption" color="muted" align="center" style={styles.closed}>
            You can&apos;t reply: this account isn&apos;t available.
          </Text>
        )}
      </KeyboardAvoidingView>
    </Screen>
  );
}

/**
 * Scrolls to a new message (or "typing…") when you sent it or were at the end anyway, and stays at
 * the end when the keyboard makes the list shorter.
 */
function useFollowNewest({ myId, isTyping }: Chat, messages: readonly Message[]) {
  const list = useRef<FlashListRef<ThreadRow>>(null);
  const atEnd = useRef(true);
  const lastOffset = useRef(0);
  const newest = messages[messages.length - 1];
  const newestId = newest?.id;
  const mine = newest?.senderId === myId;
  const followed = useRef(newestId);

  useEffect(() => {
    const sent = mine && followed.current !== newestId;
    followed.current = newestId;
    if (!sent && !atEnd.current) return;
    // Once the new row has been measured.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => void list.current?.scrollToEnd({ animated: true }));
    });
    return () => cancelAnimationFrame(frame);
  }, [newestId, mine, isTyping]);

  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
    const left = contentSize.height - layoutMeasurement.height - contentOffset.y;
    if (left < AT_END) atEnd.current = true;
    // Only scrolling up leaves the end: a new row or the keyboard doesn't.
    else if (contentOffset.y < lastOffset.current) atEnd.current = false;
    lastOffset.current = contentOffset.y;
  };
  const onLayout = () => {
    if (atEnd.current) void list.current?.scrollToEnd({ animated: false });
  };
  return { list, onScroll, onLayout };
}

/** This close to the newest message counts as being there. */
const AT_END = spacing[12];

function ChatHeader({ chat }: { chat: Chat }) {
  const { participant, isTyping } = chat;
  const { online, lastSeen } = usePresence(participant);
  const { handle, name } = participant;
  const status = isTyping
    ? 'typing…'
    : online
      ? 'Online'
      : lastSeen
        ? formatLastSeen(lastSeen)
        : handle && `@${handle}`;
  const openProfile = () => router.push({ pathname: '/user/[handle]', params: { handle } });

  return (
    <HeaderBar
      divider
      style={styles.header}
      right={
        handle ? (
          <IconButton
            icon={Info}
            iconSize="sm"
            color="textSoft"
            accessibilityLabel={`About ${name}`}
            onPress={openProfile}
          />
        ) : null
      }
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${status}. View profile`}
        disabled={!handle}
        onPress={openProfile}
        style={({ pressed }) => [styles.who, pressed && { opacity: opacity.pressed }]}
      >
        <Avatar
          name={name}
          uri={participant.avatarUrl}
          size={tokens.headerAvatarSize}
          online={online}
        />
        <View style={styles.whoText}>
          <Text variant="sectionTitle" numberOfLines={1}>
            {name}
          </Text>
          {status ? (
            <Text
              variant="small"
              color={isTyping ? 'accent' : online ? 'success' : 'muted'}
              numberOfLines={1}
            >
              {status}
            </Text>
          ) : null}
        </View>
      </Pressable>
    </HeaderBar>
  );
}

function Row({
  row,
  name,
  onRetry,
  onDiscard,
}: {
  row: ThreadRow;
  name: string;
  onRetry: (id: string) => void;
  onDiscard: (id: string) => void;
}) {
  switch (row.type) {
    case 'message':
      return (
        <MessageBubble
          message={row.message}
          mine={row.mine}
          onRepoPress={({ owner, name: repo }) =>
            void Linking.openURL(`https://github.com/${owner}/${repo}`)
          }
          style={row.gap === 'group' ? styles.groupGap : styles.gap}
        />
      );
    case 'time':
      return (
        <Text variant="small" color="muted" align="center" style={styles.time}>
          {row.label}
        </Text>
      );
    case 'receipt':
      return (
        <Text variant="seen" color="muted" align="right" style={styles.receipt}>
          {row.label}
        </Text>
      );
    case 'unsent':
      return (
        <UnsentRow
          onRetry={() => onRetry(row.message.id)}
          onDiscard={() => onDiscard(row.message.id)}
        />
      );
    case 'typing':
      return (
        <View style={styles.gap}>
          <TypingIndicator name={name} />
        </View>
      );
  }
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { height: tokens.headerHeight },
  who: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    paddingLeft: spacing[1.5],
  },
  whoText: { flex: 1, minWidth: 0 },
  note: { paddingVertical: spacing[12], paddingHorizontal: spacing[6] },
  closed: { paddingVertical: spacing[6], paddingHorizontal: spacing[6] },
  list: {
    paddingHorizontal: tokens.margin,
    paddingVertical: spacing[3],
  },
  older: { position: 'absolute', top: spacing[3], alignSelf: 'center' },
  groupGap: { paddingTop: tokens.groupGap },
  gap: { paddingTop: tokens.gap },
  time: { paddingTop: spacing[1.5], paddingBottom: spacing[2.5] },
  receipt: { paddingTop: spacing[1.5], paddingRight: spacing[1] },
});
