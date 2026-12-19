import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { Search } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { QueryState, Screen, Text, TextField } from '@/components/ui';
import { spacing } from '@/theme';

import { useInbox } from '../api/messages';
import { ConversationRow } from '../components/conversation-row';

/** Messages tab: inbox of conversations, most recent first. */
export default function MessagesScreen() {
  const [query, setQuery] = useState('');
  const { inbox, status, error, retry } = useInbox();
  const q = query.trim().toLowerCase();
  const visible = q
    ? inbox.filter(
        (c) =>
          c.participant.name.toLowerCase().includes(q) ||
          c.participant.handle.toLowerCase().includes(q) ||
          c.lastMessage.text.toLowerCase().includes(q),
      )
    : inbox;

  return (
    <Screen edges={['top', 'left', 'right']}>
      <View style={styles.top}>
        <Text variant="screenTitle" accessibilityRole="header">
          Messages
        </Text>
        <TextField
          icon={Search}
          placeholder="Search messages"
          value={query}
          onChangeText={setQuery}
          onClear={() => setQuery('')}
          autoCorrect={false}
          autoCapitalize="none"
          accessibilityLabel="Search messages"
        />
      </View>
      <FlashList
        data={visible}
        keyExtractor={(c) => c.id}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <ConversationRow
            // Not reused for someone else: it may be swiped open.
            key={item.id}
            conversation={item}
            onPress={() => router.push({ pathname: '/chat/[id]', params: { id: item.id } })}
          />
        )}
        ListEmptyComponent={
          status === 'success' ? (
            <Text variant="body" color="muted" align="center" style={styles.empty}>
              {q ? `No conversations match “${query}”.` : 'No messages yet.'}
            </Text>
          ) : (
            <QueryState status={status} error={error} onRetry={retry} />
          )
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: {
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingTop: spacing[2],
    paddingBottom: spacing[2],
  },
  empty: { paddingVertical: spacing[12], paddingHorizontal: spacing[6] },
});
