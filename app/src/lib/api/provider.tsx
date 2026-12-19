import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { defaultShouldDehydrateQuery } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { type ReactNode, useState } from 'react';

import { mocksSignature } from './config';
import { CACHE_MAX_AGE_MS, createQueryClient } from './query-client';
import { queryCacheStorage } from './storage';

/** Bump when cached response shapes change, so old caches are dropped instead of misread. */
const CACHE_VERSION = 2;

export const queryCachePersister = createAsyncStoragePersister({
  storage: queryCacheStorage,
  key: 'devconnect.query-cache',
  throttleTime: 1000,
});

/**
 * TanStack Query with the cache persisted to MMKV: screens show the last data straight away on
 * launch, then refresh. Only successful live queries are persisted, never mock data.
 */
export function ApiProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: queryCachePersister,
        maxAge: CACHE_MAX_AGE_MS,
        buster: `${CACHE_VERSION}|${mocksSignature}`,
        dehydrateOptions: {
          shouldDehydrateQuery: (query) =>
            defaultShouldDehydrateQuery(query) && query.meta?.persist !== false,
        },
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
