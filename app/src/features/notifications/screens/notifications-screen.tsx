import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Button, Chip, HeaderBar, ListRow, QueryState, Screen, Text } from '@/components/ui';
import { formatRelativeTime } from '@/lib/format';
import { isUnread, useNotificationStore } from '@/lib/stores/notifications';
import type { Notification } from '@/lib/types';
import { colors, radii, spacing, unreadDot } from '@/theme';

import { FollowButton } from '../../social/components/follow-button';
import { useMarkNotificationsRead, useNotifications } from '../api/notifications';
import { NotificationTypeBadge } from '../components/notification-type-badge';

type Filter = 'all' | 'mentions' | 'jobs';

const FILTERS: readonly { key: Filter; label: string; match: (n: Notification) => boolean }[] = [
  { key: 'all', label: 'All', match: () => true },
  { key: 'mentions', label: 'Mentions', match: (n) => n.type === 'mention' },
  { key: 'jobs', label: 'Jobs', match: (n) => n.type === 'job' },
];

type Row =
  | { type: 'group'; key: string; label: string }
  | { type: 'notification'; key: string; notification: Notification; unread: boolean };

function describe(n: Notification): { title: string; detail?: string } {
  const who = n.actor.name;
  switch (n.type) {
    case 'like':
      return { title: `${who} liked your post`, detail: n.post.body };
    case 'repost':
      return { title: `${who} reposted your post`, detail: n.post.body };
    case 'comment':
      return { title: `${who} commented on your post`, detail: n.excerpt };
    case 'mention':
      return { title: `${who} mentioned you`, detail: n.excerpt };
    case 'follow':
      return { title: `${who} started following you`, detail: formatRelativeTime(n.createdAt) };
    case 'star':
      return { title: `${who} starred ${n.repo.owner}/${n.repo.name}` };
    case 'job':
      return {
        title: `New job: ${n.job.title} at ${n.job.company}`,
        detail: `${n.job.location} · shared by @${n.actor.handle}`,
      };
  }
}

export default function NotificationsScreen() {
  const [filter, setFilter] = useState<Filter>('all');
  const readIds = useNotificationStore((s) => s.readIds);
  const { markRead, markAllRead } = useMarkNotificationsRead();
  const query = useNotifications();
  const notifications = query.data ?? [];

  const match = FILTERS.find((f) => f.key === filter)?.match ?? (() => true);
  const visible = notifications.filter(match);
  const fresh = visible.filter((n) => isUnread(n, readIds));
  const earlier = visible.filter((n) => !isUnread(n, readIds));
  const anyUnread = notifications.some((n) => isUnread(n, readIds));

  const rows: Row[] = [
    ...(fresh.length ? [{ type: 'group', key: 'g_new', label: 'New' } as const] : []),
    ...fresh.map(
      (n) => ({ type: 'notification', key: n.id, notification: n, unread: true }) as const,
    ),
    ...(earlier.length ? [{ type: 'group', key: 'g_earlier', label: 'Earlier' } as const] : []),
    ...earlier.map(
      (n) => ({ type: 'notification', key: n.id, notification: n, unread: false }) as const,
    ),
  ];

  const open = (n: Notification) => {
    markRead(n.id);
    if (n.type === 'job') {
      router.push('/discover');
    } else {
      router.push({ pathname: '/user/[handle]', params: { handle: n.actor.handle } });
    }
  };

  return (
    <Screen>
      <HeaderBar
        title="Notifications"
        right={
          <Button
            label="Mark all read"
            variant="ghost"
            size="sm"
            disabled={!anyUnread}
            onPress={() =>
              markAllRead(notifications.filter((n) => isUnread(n, readIds)).map((n) => n.id))
            }
          />
        }
      />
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
        data={rows}
        keyExtractor={(row) => row.key}
        getItemType={(row) => row.type}
        extraData={readIds}
        renderItem={({ item }) => {
          if (item.type === 'group') {
            return (
              <Text
                variant="overline"
                color="muted"
                style={styles.group}
                accessibilityRole="header"
              >
                {item.label.toUpperCase()}
              </Text>
            );
          }
          const n = item.notification;
          const { title, detail } = describe(n);
          return (
            <ListRow
              avatar={{ name: n.actor.name, uri: n.actor.avatarUrl }}
              avatarBadge={
                <NotificationTypeBadge
                  type={n.type}
                  backgroundColor={item.unread ? 'surface' : 'bg'}
                />
              }
              highlighted={item.unread}
              title={title}
              titleLines={2}
              subtitle={detail}
              subtitleLines={2}
              onPress={() => open(n)}
              right={
                n.type === 'follow' ? (
                  <FollowButton user={n.actor} followsMe />
                ) : (
                  <View style={styles.right}>
                    <Text variant="meta" color="muted">
                      {formatRelativeTime(n.createdAt)}
                    </Text>
                    {item.unread ? <View style={styles.dot} accessibilityLabel="Unread" /> : null}
                  </View>
                )
              }
            />
          );
        }}
        ListEmptyComponent={
          query.status === 'success' ? (
            <Text variant="body" color="muted" align="center" style={styles.empty}>
              {filter === 'mentions'
                ? 'No mentions yet.'
                : filter === 'jobs'
                  ? 'No job alerts yet.'
                  : "You're all caught up."}
            </Text>
          ) : (
            <QueryState
              status={query.status}
              error={query.error}
              onRetry={() => void query.refetch()}
            />
          )
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { gap: spacing[2], paddingHorizontal: spacing[4], paddingVertical: spacing[2] },
  group: { paddingHorizontal: spacing[4], paddingTop: spacing[4], paddingBottom: spacing[2] },
  right: { alignItems: 'flex-end', alignSelf: 'flex-start', gap: spacing[2] },
  dot: {
    width: unreadDot,
    height: unreadDot,
    borderRadius: radii.full,
    backgroundColor: colors.accent,
  },
  empty: { paddingVertical: spacing[12], paddingHorizontal: spacing[6] },
});
