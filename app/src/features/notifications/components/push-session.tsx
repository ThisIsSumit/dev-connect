import { useQueryClient } from '@tanstack/react-query';
import type { NotificationResponse } from 'expo-notifications';
import { type Href, router } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { api } from '@/lib/api';
import { getOpenChat, loadNotifications, type PushData, registerForPush } from '@/lib/push';

/** Where a push may lead. Anything else in one is ignored. */
const SCREEN = /^\/(?:discover|(?:post|user|chat)\/[\w.-]+)$/;

/**
 * Push notifications while someone is signed in with a profile: registers the phone (if they
 * allowed it; it never asks), opens what a tapped push is about, also when that started the app,
 * and refreshes the list and the bell when one arrives. Draws nothing. Mounted by the root layout.
 */
export function PushSession() {
  const queryClient = useQueryClient();

  useEffect(() => {
    let stopped = false;
    const subscriptions: { remove: () => void }[] = [];
    const refresh = () => void queryClient.invalidateQueries({ queryKey: ['notifications'] });

    void registerForPush();
    void loadNotifications().then((notifications) => {
      if (!notifications || stopped) return;

      let handled: string | undefined;
      const open = ({ notification }: NotificationResponse) => {
        const { identifier, content } = notification.request;
        // The tap that started the app can be reported twice.
        if (handled === identifier) return;
        handled = identifier;
        notifications.clearLastNotificationResponse();
        const { url, notificationId, conversationId } = (content.data ?? {}) as PushData;
        if (typeof url === 'string' && SCREEN.test(url)) {
          if (!conversationId || conversationId !== getOpenChat()) router.push(url as Href);
        }
        if (notificationId) {
          api
            .post<void>('/notifications/read', { ids: [notificationId] })
            .then(refresh)
            .catch(() => undefined);
        }
      };

      const last = notifications.getLastNotificationResponse();
      if (last) open(last);
      subscriptions.push(
        notifications.addNotificationResponseReceivedListener(open),
        notifications.addNotificationReceivedListener(refresh),
      );
    });

    // They may have just allowed notifications in the phone's settings.
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void registerForPush();
    });
    return () => {
      stopped = true;
      appState.remove();
      for (const subscription of subscriptions) subscription.remove();
    };
  }, [queryClient]);

  return null;
}
