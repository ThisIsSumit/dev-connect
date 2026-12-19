import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button, Chip, Divider, HeaderBar, QueryState, Screen, Text } from '@/components/ui';
import { flattenPages } from '@/lib/api';
import { isUnread, useNotificationStore } from '@/lib/stores/notifications';
import type { Notification } from '@/lib/types';
import { opacity, spacing, touchTarget } from '@/theme';

import { useCurrentUser } from '../../profile/api/profile';
import {
  type NotificationFilter,
  useHasUnreadNotifications,
  useMarkNotificationsRead,
  useNotifications,
} from '../api/notifications';
import { NotificationRow } from '../components/notification-row';

const FILTERS: readonly { key: NotificationFilter; label: string; empty: string }[] = [
  { key: 'all', label: 'All', empty: "You're all caught up." },
  { key: 'mention', label: 'Mentions', empty: 'No mentions yet.' },
  { key: 'job', label: 'Jobs', empty: 'No job alerts yet.' },
];

type Row =
  | { type: 'group'; key: string; label: string; divider: boolean }
  | { type: 'notification'; key: string; notification: Notification; unread: boolean };

const NO_SKILLS: readonly string[] = [];

export default function NotificationsScreen() {
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const read = useNotificationStore();
  const { markRead, markAllRead } = useMarkNotificationsRead();
  const anyUnread = useHasUnreadNotifications();
  const newest = flattenPages(useNotifications().data)[0];
  const query = useNotifications(filter);
  const skills = useCurrentUser().data?.skills ?? NO_SKILLS;

  // One that moved between pages while loading (a new like) comes twice: the first is right.
  const seen = new Set<string>();
  const fresh: Row[] = [];
  const earlier: Row[] = [];
  for (const notification of flattenPages(query.data)) {
    const key = notification.id;
    if (seen.has(key)) continue;
    seen.add(key);
    const unread = isUnread(notification, read);
    (unread ? fresh : earlier).push({ type: 'notification', key, notification, unread });
  }
  const rows: Row[] = [
    ...(fresh.length
      ? [{ type: 'group', key: 'g_new', label: 'New', divider: false } as const]
      : []),
    ...fresh,
    ...(earlier.length
      ? [{ type: 'group', key: 'g_earlier', label: 'Earlier', divider: fresh.length > 0 } as const]
      : []),
    ...earlier,
  ];

  const open = (n: Notification) => {
    if (isUnread(n, read)) markRead(n);
    switch (n.type) {
      case 'job':
        return router.push('/discover');
      case 'follow':
      case 'star':
        return router.push({ pathname: '/user/[handle]', params: { handle: n.actor.handle } });
      default:
        return router.push({ pathname: '/post/[id]', params: { id: n.post.id } });
    }
  };
  const reply = (n: Notification) => {
    if (n.type !== 'mention') return;
    if (isUnread(n, read)) markRead(n);
    router.push({ pathname: '/post/[id]', params: { id: n.post.id, comment: '1' } });
  };

  return (
    <Screen>
      <HeaderBar
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !anyUnread }}
            disabled={!anyUnread}
            onPress={() => newest && markAllRead(newest)}
            style={({ pressed }) => [
              styles.markAll,
              pressed && { opacity: opacity.pressed },
              !anyUnread && { opacity: opacity.disabled },
            ]}
          >
            <Text variant="headerAction" color="accent">
              Mark all read
            </Text>
          </Pressable>
        }
      >
        <Text variant="wordmark" numberOfLines={1} accessibilityRole="header">
          Notifications
        </Text>
      </HeaderBar>
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          {FILTERS.map((f) => (
            <Chip
              key={f.key}
              variant="filter"
              label={f.label}
              selected={f.key === filter}
              onPress={() => setFilter(f.key)}
            />
          ))}
        </ScrollView>
      </View>
      <FlashList
        // Each filter starts at its top.
        key={filter}
        data={rows}
        keyExtractor={(row) => row.key}
        getItemType={(row) => (row.type === 'group' ? 'group' : row.notification.type)}
        extraData={skills}
        onEndReached={() => {
          // Not after a failed page: the Retry row asks first, instead of failing in a loop.
          if (query.hasNextPage && !query.isFetchingNextPage && !query.isFetchNextPageError) {
            void query.fetchNextPage();
          }
        }}
        renderItem={({ item }) =>
          item.type === 'group' ? (
            <>
              {item.divider ? <Divider /> : null}
              <Text
                variant="overline"
                color="muted"
                style={styles.group}
                accessibilityRole="header"
              >
                {item.label.toUpperCase()}
              </Text>
            </>
          ) : (
            <NotificationRow
              notification={item.notification}
              unread={item.unread}
              skills={skills}
              onPress={() => open(item.notification)}
              onReply={() => reply(item.notification)}
            />
          )
        }
        ListEmptyComponent={
          query.status === 'success' ? (
            <Text variant="body" color="muted" align="center" style={styles.empty}>
              {FILTERS.find((f) => f.key === filter)?.empty}
            </Text>
          ) : (
            <QueryState
              status={query.status}
              error={query.error}
              onRetry={() => void query.refetch()}
            />
          )
        }
        ListFooterComponent={
          query.isFetchingNextPage ? (
            <QueryState status="pending" />
          ) : query.isFetchNextPageError ? (
            <View style={styles.retry} accessibilityLiveRegion="polite">
              <Text variant="caption" color="muted" style={styles.retryText}>
                {"Couldn't load more."}
              </Text>
              <Button
                label="Retry"
                variant="outline"
                size="sm"
                onPress={() => void query.fetchNextPage()}
              />
            </View>
          ) : null
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  markAll: {
    minHeight: touchTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing[3.5],
  },
  chips: { gap: spacing[2], paddingHorizontal: spacing[4], paddingBottom: spacing[2] },
  group: { paddingHorizontal: spacing[4], paddingTop: spacing[3], paddingBottom: spacing[2] },
  empty: { paddingVertical: spacing[12], paddingHorizontal: spacing[6] },
  retry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  retryText: { flex: 1 },
});
