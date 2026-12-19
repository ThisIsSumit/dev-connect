import { useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { askForPush, getPushPermission, type PushPermission } from '@/lib/push';

/** Whether this phone shows our notifications, and a way to turn them on. */
export function usePushPermission() {
  const [permission, setPermission] = useState<PushPermission>('unsupported');

  useEffect(() => {
    let left = false;
    const check = () =>
      void getPushPermission().then((now) => {
        if (!left) setPermission(now);
      });
    check();
    // Back from the phone's settings.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      left = true;
      subscription.remove();
    };
  }, []);

  return {
    permission,
    /** Asks, or opens the phone's settings once it can't ask any more. */
    turnOn: async () => {
      if (permission === 'blocked') await Linking.openSettings();
      else setPermission(await askForPush());
    },
  };
}
