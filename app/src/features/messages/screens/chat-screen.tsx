import { FlashList } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { Send } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  KeyboardAvoidingView,
  useReanimatedKeyboardAnimation,
} from 'react-native-keyboard-controller';
import Animated, { interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Avatar,
  HeaderBar,
  IconButton,
  MessageBubble,
  QueryState,
  Screen,
  Text,
  TextField,
  TypingIndicator,
} from '@/components/ui';
import type { Conversation, Message } from '@/lib/types';
import { borderWidth, chat, colors, opacity, spacing } from '@/theme';

import { useCurrentUser } from '../../profile/api/profile';
import {
  useConversation,
  useConversationMessages,
  useMarkConversationRead,
  useSendMessage,
} from '../api/messages';

type Row =
  | { type: 'message'; key: string; message: Message; mine: boolean; groupStart: boolean }
  | { type: 'seen'; key: string; label: string }
  | { type: 'typing'; key: string };

/** Newest first, for the inverted list. */
function buildRows(messages: readonly Message[], typing: boolean, myId: string | undefined): Row[] {
  const rows: Row[] = [];
  if (typing) rows.push({ type: 'typing', key: 'typing' });
  const last = messages[messages.length - 1];
  if (last && last.senderId === myId) {
    rows.push({ type: 'seen', key: 'seen', label: last.readAt ? 'Seen' : 'Sent' });
  }
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (!message) continue;
    const older = messages[i - 1];
    rows.push({
      type: 'message',
      key: message.id,
      message,
      mine: message.senderId === myId,
      groupStart: !older || older.senderId !== message.senderId,
    });
  }
  return rows;
}

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useConversation(id);
  const conversation = query.data;

  if (conversation === undefined) {
    return (
      <Screen>
        <HeaderBar title="Chat" />
        <QueryState
          status={query.status === 'error' ? 'error' : 'pending'}
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      </Screen>
    );
  }

  if (conversation === null) {
    return (
      <Screen>
        <HeaderBar title="Chat" />
        <Text variant="body" color="muted" align="center" style={styles.missing}>
          This conversation was not found.
        </Text>
      </Screen>
    );
  }
  return <Chat conversation={conversation} />;
}

function Chat({ conversation }: { conversation: Conversation }) {
  const { participant } = conversation;
  const messages = useConversationMessages(conversation.id);
  const { send } = useSendMessage(conversation.id);
  const myId = useCurrentUser().data?.id;
  const [draft, setDraft] = useState('');

  useMarkConversationRead(conversation.id);

  const rows = buildRows(messages, Boolean(conversation.isTyping), myId);
  const canSend = draft.trim().length > 0;
  const status = conversation.isTyping
    ? 'typing…'
    : participant.online
      ? 'Online'
      : `@${participant.handle}`;
  const openProfile = () =>
    router.push({ pathname: '/user/[handle]', params: { handle: participant.handle } });

  const submit = () => {
    if (!canSend) return;
    send(draft.trim());
    setDraft('');
  };

  return (
    <Screen edges={['top', 'left', 'right']}>
      <HeaderBar divider>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${participant.name}, ${status}. View profile`}
          onPress={openProfile}
          style={({ pressed }) => [styles.who, pressed && { opacity: opacity.pressed }]}
        >
          <Avatar
            name={participant.name}
            size={chat.headerAvatarSize}
            online={participant.online}
          />
          <View style={styles.whoText}>
            <Text variant="name" numberOfLines={1}>
              {participant.name}
            </Text>
            <Text
              variant="meta"
              color={conversation.isTyping ? 'accent' : participant.online ? 'success' : 'muted'}
              numberOfLines={1}
            >
              {status}
            </Text>
          </View>
        </Pressable>
      </HeaderBar>

      <KeyboardAvoidingView behavior="padding" automaticOffset style={styles.fill}>
        <FlashList
          inverted
          data={rows}
          keyExtractor={(row) => row.key}
          getItemType={(row) => row.type}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            switch (item.type) {
              case 'message':
                return (
                  <MessageBubble
                    message={item.message}
                    mine={item.mine}
                    style={item.groupStart ? styles.groupStart : styles.grouped}
                  />
                );
              case 'seen':
                return (
                  <Text variant="meta" color="muted" align="right" style={styles.seen}>
                    {item.label}
                  </Text>
                );
              case 'typing':
                return (
                  <View style={styles.groupStart}>
                    <TypingIndicator name={participant.name} />
                  </View>
                );
            }
          }}
        />
        <InputBar
          value={draft}
          onChangeText={setDraft}
          onSend={submit}
          canSend={canSend}
          placeholder={`Message @${participant.handle}`}
        />
      </KeyboardAvoidingView>
    </Screen>
  );
}

function InputBar({
  value,
  onChangeText,
  onSend,
  canSend,
  placeholder,
}: {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  canSend: boolean;
  placeholder: string;
}) {
  const insets = useSafeAreaInsets();
  const { progress } = useReanimatedKeyboardAnimation();
  const closedPadding = Math.max(insets.bottom, spacing[2]);
  // With the keyboard up, the safe-area inset is under the keyboard; drop it so there's no gap.
  const animated = useAnimatedStyle(() => ({
    paddingBottom: interpolate(progress.get(), [0, 1], [closedPadding, spacing[2]]),
  }));

  return (
    <Animated.View style={[styles.inputBar, animated]}>
      <TextField
        multiline
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        accessibilityLabel="Message"
        containerStyle={styles.input}
      />
      <IconButton
        icon={Send}
        iconSize="md"
        accessibilityLabel="Send"
        active={canSend}
        disabled={!canSend}
        onPress={onSend}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  missing: { paddingVertical: spacing[12], paddingHorizontal: spacing[6] },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  whoText: { flex: 1, minWidth: 0 },
  list: { paddingHorizontal: spacing[4], paddingVertical: spacing[3] },
  groupStart: { paddingTop: spacing[3] },
  grouped: { paddingTop: spacing[1] },
  seen: { paddingTop: spacing[1] },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing[1],
    paddingLeft: spacing[4],
    paddingRight: spacing[1],
    paddingTop: spacing[2],
    borderTopWidth: borderWidth,
    borderTopColor: colors.divider,
    backgroundColor: colors.bg,
  },
  input: { flex: 1 },
});
