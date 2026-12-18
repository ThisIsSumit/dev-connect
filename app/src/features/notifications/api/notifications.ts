import { useMutation, useQueryClient } from '@tanstack/react-query';

import { api, USE_MOCKS, useFeatureQuery } from '@/lib/api';
import { isUnread, useNotificationStore } from '@/lib/stores/notifications';
import type { Notification } from '@/lib/types';
import { notifications } from '@/mocks';

const NONE: readonly Notification[] = [];

/** GET /notifications → Notification[], newest first. */
export function useNotifications() {
  return useFeatureQuery<readonly Notification[]>({
    feature: 'notifications',
    key: ['list'],
    mock: () => notifications,
    fetch: (signal) => api.get<readonly Notification[]>('/notifications', { signal }),
  });
}

/** For the Feed bell. */
export function useHasUnreadNotifications(): boolean {
  const { data } = useNotifications();
  const readIds = useNotificationStore((s) => s.readIds);
  return (data ?? NONE).some((n) => isUnread(n, readIds));
}

/**
 * Mark notifications read at once; when live, POST /notifications/:id/read (one) or
 * POST /notifications/read-all, and undo if the server refuses.
 */
export function useMarkNotificationsRead() {
  const markRead = useNotificationStore((s) => s.markRead);
  const markUnread = useNotificationStore((s) => s.markUnread);
  const queryClient = useQueryClient();
  const { mutate } = useMutation({
    mutationFn: async (ids: readonly string[] | 'all') => {
      if (ids === 'all') {
        await api.post<void>('/notifications/read-all');
        return;
      }
      await Promise.all(
        ids.map((id) => api.post<void>(`/notifications/${encodeURIComponent(id)}/read`)),
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const save = (ids: readonly string[], request: readonly string[] | 'all') => {
    markRead(ids);
    if (USE_MOCKS.notifications) return;
    mutate(request, { onError: () => markUnread(ids) });
  };

  return {
    markRead: (id: string) => save([id], [id]),
    markAllRead: (ids: readonly string[]) => save(ids, 'all'),
  };
}
