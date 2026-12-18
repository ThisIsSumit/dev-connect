import Constants from 'expo-constants';

/** Features that can load from mocks or the API independently. */
export const FEATURES = [
  'feed',
  'discover',
  'jobs',
  'profile',
  'social',
  'messages',
  'notifications',
  'posts',
] as const;
export type Feature = (typeof FEATURES)[number];

/**
 * Which features serve mock data (`app/src/mocks`) instead of calling the API.
 * Flip one to `false` here once its endpoints exist, or leave the code alone and set
 * `EXPO_PUBLIC_LIVE_FEATURES=feed,notifications` (or `all`) in `app/.env` and restart Metro.
 */
const MOCKED_IN_CODE: Readonly<Record<Feature, boolean>> = {
  feed: true,
  discover: true,
  jobs: true,
  profile: true,
  social: true,
  messages: true,
  notifications: true,
  posts: true,
};

function liveFromEnv(): ReadonlySet<string> {
  const raw = process.env.EXPO_PUBLIC_LIVE_FEATURES ?? '';
  const names = raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return new Set(names.includes('all') ? FEATURES : names);
}

const live = liveFromEnv();

export const USE_MOCKS: Readonly<Record<Feature, boolean>> = Object.fromEntries(
  FEATURES.map((f) => [f, MOCKED_IN_CODE[f] && !live.has(f)]),
) as Record<Feature, boolean>;

/** Changes whenever the flags do, so a cache persisted under other flags is thrown away. */
export const mocksSignature = FEATURES.map((f) => `${f}:${USE_MOCKS[f] ? 'mock' : 'live'}`).join(
  ',',
);

const DEFAULT_PORT = 3000;

/**
 * Where the API lives. `EXPO_PUBLIC_API_URL` wins. In development the API runs on the same machine
 * as Metro, so a phone reaches it on Metro's LAN address (`hostUri`, e.g. 192.168.1.20:8081).
 */
function resolveApiUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/+$/, '');
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host || 'localhost'}:${DEFAULT_PORT}`;
}

export const API_URL = resolveApiUrl();
