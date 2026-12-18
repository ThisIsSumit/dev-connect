import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

import { isApiError } from './errors';

/** How long persisted data is kept. Queries must live in memory at least as long to be persisted. */
export const CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const MAX_RETRIES = 2;

// Refetch stale queries when the app returns to the foreground (web already uses window focus).
if (Platform.OS !== 'web') {
  focusManager.setEventListener((setFocused) => {
    const subscription = AppState.addEventListener('change', (state) =>
      setFocused(state === 'active'),
    );
    return () => subscription.remove();
  });
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: CACHE_MAX_AGE_MS,
        // Retry only what can succeed next time: no response, 5xx, timeouts, rate limits.
        // Never 4xx such as NOT_FOUND or PROFILE_REQUIRED.
        retry: (failureCount, error) =>
          isApiError(error) && error.isRetryable && failureCount < MAX_RETRIES,
      },
      mutations: { retry: false },
    },
  });
}
