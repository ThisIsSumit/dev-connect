import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { api, featureQueryOptions, useFeatureQuery, USE_MOCKS } from '@/lib/api';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  type NotificationKind,
  type NotificationSettings,
  useLocalNotificationSettings,
  useNotificationOverrides,
} from '@/lib/stores/notification-settings';

import { localProfileKey } from '../../profile/api/profile';

// Settings belong to the profile: they follow `USE_MOCKS.profile`.

const settingsQuery = {
  feature: 'profile',
  key: ['settings'],
  mock: () =>
    useLocalNotificationSettings.getState().settings[localProfileKey()] ??
    DEFAULT_NOTIFICATION_SETTINGS,
  fetch: (signal: AbortSignal) => api.get<NotificationSettings>('/users/me/settings', { signal }),
} as const;

/** GET /users/me/settings, with switches still saving applied on top. */
export function useNotificationSettings() {
  const query = useFeatureQuery<NotificationSettings>(settingsQuery);
  const overrides = useNotificationOverrides((s) => s.overrides);
  const data = useMemo(
    () => (query.data ? { ...query.data, ...overrides } : undefined),
    [query.data, overrides],
  );
  return { ...query, data };
}

/**
 * PATCH /users/me/settings for one switch, optimistically: the switch flips at once and flips
 * back if the save fails.
 */
export function useSetNotificationSetting() {
  const queryClient = useQueryClient();
  const key = featureQueryOptions<NotificationSettings>(settingsQuery).queryKey;
  return useMutation({
    mutationFn: async ({ kind, value }: { kind: NotificationKind; value: boolean }) => {
      if (!USE_MOCKS.profile) {
        return api.patch<NotificationSettings>('/users/me/settings', { [kind]: value });
      }
      const local = useLocalNotificationSettings.getState();
      const saved = {
        ...(local.settings[localProfileKey()] ?? DEFAULT_NOTIFICATION_SETTINGS),
        [kind]: value,
      };
      local.save(localProfileKey(), saved);
      return saved;
    },
    onMutate: ({ kind, value }) => useNotificationOverrides.getState().set(kind, value),
    onSuccess: (settings, { kind, value }) => {
      queryClient.setQueryData(key, settings);
      useNotificationOverrides.getState().settle(kind, value);
    },
    onError: (_error, { kind, value }) => useNotificationOverrides.getState().settle(kind, value),
  });
}
