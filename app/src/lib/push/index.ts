import Constants from 'expo-constants';
import { isRunningInExpoGo } from 'expo';
import { Platform } from 'react-native';

import { api, USE_MOCKS } from '@/lib/api';

// Push notifications, sent by the API's worker. What's in one: server/src/lib/push-content.ts.

type Notifications = typeof import('expo-notifications');

/** What the API puts in a push. */
export type PushData = {
  /** The screen it's about: /post/…, /user/…, /chat/… or /discover. */
  url?: string;
  notificationId?: string;
  conversationId?: string;
};

/**
 * Phones only, and not Expo Go on Android: it lost push in SDK 53 (a development build has it).
 * With mocked notifications there's no API to send any.
 */
const supported =
  Platform.OS !== 'web' &&
  !(Platform.OS === 'android' && isRunningInExpoGo()) &&
  !USE_MOCKS.notifications;

/** Android lets people switch each of these off. Same names as in server/src/lib/push-content.ts. */
const CHANNELS = { messages: 'Messages', activity: 'Activity' } as const;

/** The chat on screen. Its messages don't need a banner. */
let openChat: string | null = null;
export const setOpenChat = (conversationId: string | null) => {
  openChat = conversationId;
};
export const getOpenChat = () => openChat;

let loaded: Promise<Notifications | null> | undefined;

/** expo-notifications, set up on first use. Null where push can't work. */
export function loadNotifications(): Promise<Notifications | null> {
  loaded ??= supported ? setUp() : Promise.resolve(null);
  return loaded;
}

async function setUp(): Promise<Notifications | null> {
  try {
    const notifications = await import('expo-notifications');
    // While the app is open. Otherwise the phone shows them by itself.
    notifications.setNotificationHandler({
      handleNotification: ({ request }) => {
        const { conversationId } = (request.content.data ?? {}) as PushData;
        const show = !conversationId || conversationId !== openChat;
        return Promise.resolve({
          shouldShowBanner: show,
          shouldShowList: show,
          shouldPlaySound: show,
          shouldSetBadge: false,
        });
      },
    });
    // Android doesn't ask for permission before there's a channel.
    if (Platform.OS === 'android') {
      const { HIGH, DEFAULT } = notifications.AndroidImportance;
      await notifications.setNotificationChannelAsync('messages', {
        name: CHANNELS.messages,
        importance: HIGH,
      });
      await notifications.setNotificationChannelAsync('activity', {
        name: CHANNELS.activity,
        importance: DEFAULT,
      });
    }
    return notifications;
  } catch (error) {
    if (__DEV__) console.warn('Push notifications are unavailable', error);
    return null;
  }
}

/** `blocked`: they said no, and only the phone's settings can change it now. */
export type PushPermission = 'unsupported' | 'granted' | 'ask' | 'blocked';

export async function getPushPermission(): Promise<PushPermission> {
  const notifications = await loadNotifications();
  if (!notifications) return 'unsupported';
  const { granted, canAskAgain } = await notifications.getPermissionsAsync();
  return granted ? 'granted' : canAskAgain ? 'ask' : 'blocked';
}

/** Shows the phone's permission question, unless it was answered before, and registers on a yes. */
export async function askForPush(): Promise<PushPermission> {
  const notifications = await loadNotifications();
  if (!notifications) return 'unsupported';
  const { granted } = await notifications.requestPermissionsAsync();
  if (granted) void registerForPush();
  return getPushPermission();
}

/** This phone's token, once the API has it. */
let registered: string | null = null;
let registering: Promise<void> | undefined;

/**
 * Gives the API this phone's push token, if they allowed notifications. Never asks and never
 * throws: without push everything still shows up in the app.
 */
export function registerForPush(): Promise<void> {
  registering ??= register()
    .catch((error: unknown) => {
      if (__DEV__) console.warn('Registering for push notifications failed', error);
    })
    .finally(() => {
      registering = undefined;
    });
  return registering;
}

async function register(): Promise<void> {
  const notifications = await loadNotifications();
  if (registered || !notifications) return;
  if ((await getPushPermission()) !== 'granted') return;
  const projectId: string | undefined =
    Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.['eas']?.projectId;
  if (!projectId) {
    throw new Error('No EAS project id in app.json: run `npx eas-cli init` (see the README)');
  }
  const { data: token } = await notifications.getExpoPushTokenAsync({ projectId });
  await api.post<void>('/devices', { token, platform: Platform.OS });
  registered = token;
}

const GIVE_UP_MS = 1_500;

/**
 * For signing out: stops this phone's pushes and clears the ones it shows, while still allowed to.
 * Best effort, without waiting long for a bad network.
 */
export async function unregisterFromPush(): Promise<void> {
  const unregister = async () => {
    await registering;
    const token = registered;
    registered = null;
    if (!token) return;
    const notifications = await loadNotifications();
    void notifications?.dismissAllNotificationsAsync();
    await api.delete<void>(`/devices/${encodeURIComponent(token)}`);
  };
  await Promise.race([
    unregister().catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, GIVE_UP_MS)),
  ]);
}
