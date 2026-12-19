import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const NOTIFICATION_KINDS = [
  'likes',
  'comments',
  'mentions',
  'reposts',
  'follows',
  'jobs',
  'messages',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];
export type NotificationSettings = Readonly<Record<NotificationKind, boolean>>;

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  likes: true,
  comments: true,
  mentions: true,
  reposts: true,
  follows: true,
  jobs: true,
  messages: true,
};

/**
 * Switches flipped on this device and not yet confirmed by the server, applied on top of the
 * loaded settings. features/settings/api/settings.ts sends them and drops them when they settle.
 */
type OverridesState = {
  overrides: Partial<Record<NotificationKind, boolean>>;
  set: (kind: NotificationKind, value: boolean) => void;
  /** Drops the override, unless a newer flip replaced it meanwhile. */
  settle: (kind: NotificationKind, value: boolean) => void;
};

export const useNotificationOverrides = create<OverridesState>()((set) => ({
  overrides: {},
  set: (kind, value) => set((s) => ({ overrides: { ...s.overrides, [kind]: value } })),
  settle: (kind, value) =>
    set((s) => {
      if (s.overrides[kind] !== value) return s;
      const { [kind]: _settled, ...overrides } = s.overrides;
      return { overrides };
    }),
}));

/**
 * The mocked GET/PATCH /users/me/settings: saved per account on the device while the profile
 * feature is mocked. Unused once it's live.
 */
type LocalSettingsState = {
  settings: Readonly<Record<string, NotificationSettings>>;
  save: (key: string, settings: NotificationSettings) => void;
};

export const useLocalNotificationSettings = create<LocalSettingsState>()(
  persist(
    (set) => ({
      settings: {},
      save: (key, settings) => set((s) => ({ settings: { ...s.settings, [key]: settings } })),
    }),
    {
      name: 'devconnect.notification-settings',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
