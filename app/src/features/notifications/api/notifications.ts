import { useMutation, useQueryClient } from '@tanstack/react-query';

import { api, flattenPages, USE_MOCKS, useFeatureInfiniteQuery } from '@/lib/api';
import { isUnread, type ReadState, useNotificationStore } from '@/lib/stores/notifications';
import type { Notification, Page } from '@/lib/types';
import { notifications } from '@/mocks';

export type NotificationFilter = 'all' | 'mention' | 'job';

/** GET /notifications also counts everything unread, on every page. */
type NotificationsPage = Page<Notification> & { unreadCount?: number };

/** While the app is open, so the bell's dot also appears without push. */
const REFRESH_MS = 60_000;

/** GET /notifications?type=&cursor=, newest first, 20 at a time. */
export function useNotifications(filter: NotificationFilter = 'all') {
  const type = filter === 'all' ? undefined : filter;
  return useFeatureInfiniteQuery<Notification>({
    feature: 'notifications',
    key: ['pages', filter],
    mock: () => (type ? notifications.filter((n) => n.type === type) : notifications),
    fetch: (cursor, signal) =>
      api.get<NotificationsPage>('/notifications', { query: { type, cursor }, signal }),
    refetchInterval: REFRESH_MS,
  });
}

/** For the Feed bell, and "Mark all read". */
export function useHasUnreadNotifications(): boolean {
  const { data } = useNotifications();
  const read = useNotificationStore();
  const loaded = flattenPages(data);
  if (loaded.some((n) => isUnread(n, read))) return true;
  // Older ones than those loaded.
  const first: NotificationsPage | undefined = data?.pages[0];
  const unreadCount = first?.unreadCount ?? 0;
  return read.allReadAt === null && unreadCount > loaded.filter((n) => !n.read).length;
}

/**
 * Marks notifications read at once; when live, POST /notifications/read, undone if the server
 * refuses.
 */
export function useMarkNotificationsRead() {
  const queryClient = useQueryClient();
  const { mutate } = useMutation({
    mutationFn: (body: { ids: readonly string[] } | { all: true }) =>
      api.post<void>('/notifications/read', body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const save = (change: () => void, body: { ids: readonly string[] } | { all: true }) => {
    const before: ReadState = useNotificationStore.getState();
    change();
    if (USE_MOCKS.notifications) return;
    mutate(body, { onError: () => useNotificationStore.getState().restore(before) });
  };

  return {
    markRead: (n: Notification) =>
      save(() => useNotificationStore.getState().markRead(n), { ids: [n.id] }),
    markAllRead: (newest: Notification) =>
      save(() => useNotificationStore.getState().markAllRead(newest.createdAt), { all: true }),
  };
}
