import { Platform, TurboModuleRegistry } from 'react-native';

type KeyValueStore = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

function memoryStore(): KeyValueStore {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

let opened: Promise<KeyValueStore> | undefined;

/**
 * Whether MMKV can load. Its native side (Nitro) isn't in Expo Go, and importing it there throws
 * while the module is evaluated. Metro reports that as a fatal error (red screen) even when the
 * import's promise is caught, so check for the native module before importing anything.
 * On web MMKV uses localStorage and needs no native code.
 */
function mmkvAvailable(): boolean {
  return Platform.OS === 'web' || TurboModuleRegistry.get('NitroModules') != null;
}

/**
 * MMKV, loaded on first use. Where it isn't available (Expo Go) the cache lives in memory for the
 * session instead; development builds and release apps persist it.
 */
function open(): Promise<KeyValueStore> {
  opened ??= openStore();
  return opened;
}

function openStore(): Promise<KeyValueStore> {
  if (!mmkvAvailable()) {
    if (__DEV__) {
      console.info('[api] MMKV is not in this build (Expo Go?): the query cache stays in memory.');
    }
    return Promise.resolve(memoryStore());
  }
  return import('react-native-mmkv')
    .then(({ createMMKV }): KeyValueStore => {
      const mmkv = createMMKV({ id: 'devconnect.query-cache' });
      return {
        getItem: (key) => mmkv.getString(key) ?? null,
        setItem: (key, value) => mmkv.set(key, value),
        removeItem: (key) => void mmkv.remove(key),
      };
    })
    .catch((error: unknown) => {
      if (__DEV__) {
        console.warn(
          '[api] MMKV is unavailable (Expo Go?), so the query cache will not survive restarts.',
          error,
        );
      }
      return memoryStore();
    });
}

/** Storage for the persisted TanStack Query cache. */
export const queryCacheStorage = {
  getItem: async (key: string): Promise<string | null> => (await open()).getItem(key),
  setItem: async (key: string, value: string): Promise<void> => (await open()).setItem(key, value),
  removeItem: async (key: string): Promise<void> => (await open()).removeItem(key),
};
