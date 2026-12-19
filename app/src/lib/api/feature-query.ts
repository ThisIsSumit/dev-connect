import {
  type InfiniteData,
  keepPreviousData,
  queryOptions,
  type QueryKey,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query';

import type { Page } from '@/lib/types';

import { type Feature, USE_MOCKS } from './config';

declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: {
      /** False for mock data, which must never be written to the persisted cache. */
      persist?: boolean;
    };
  }
}

/**
 * The query key for a feature: `[feature, 'mock' | 'live', ...parts]`. Mock and live data never
 * share a cache entry, and `invalidateQueries({ queryKey: [feature] })` reaches both.
 */
export function featureKey(feature: Feature, ...parts: readonly unknown[]): QueryKey {
  return [feature, USE_MOCKS[feature] ? 'mock' : 'live', ...parts];
}

type FeatureQuery<T> = {
  feature: Feature;
  key: readonly unknown[];
  /** The data while the feature is mocked. Returned synchronously, so screens render it on first paint. */
  mock: () => T;
  /** The data from the API once the feature is live. Pass `signal` to the client. */
  fetch: (signal: AbortSignal) => Promise<T>;
  enabled?: boolean;
  /** Keep live results in the persisted cache (default). `false` for short-lived answers. */
  persist?: boolean;
  /** Live data only; mocks never go stale. Defaults to the client's 30 s. */
  staleTime?: number;
  /** Live data only: refetch this often (ms) while the app is in the foreground. */
  refetchInterval?: number;
};

/**
 * The query options behind `useFeatureQuery`, for `queryClient.fetchQuery` / `setQueryData`
 * outside a component.
 */
export function featureQueryOptions<T>({
  feature,
  key,
  mock,
  fetch,
  persist = true,
  staleTime,
}: FeatureQuery<T>) {
  const mocked = USE_MOCKS[feature];
  return queryOptions<T>({
    queryKey: featureKey(feature, ...key),
    queryFn: mocked ? () => mock() : ({ signal }) => fetch(signal),
    initialData: mocked ? mock : undefined,
    staleTime: mocked ? Infinity : staleTime,
    meta: { persist: !mocked && persist },
  });
}

/** useQuery that reads mocks or the API depending on `USE_MOCKS[feature]`. */
export function useFeatureQuery<T>(query: FeatureQuery<T>) {
  return useQuery<T>({
    ...featureQueryOptions(query),
    enabled: query.enabled,
    refetchInterval: USE_MOCKS[query.feature] ? false : query.refetchInterval,
  });
}

type FeatureInfiniteQuery<TItem> = {
  feature: Feature;
  key: readonly unknown[];
  /** Mock data comes as one page with no next cursor. */
  mock: () => readonly TItem[];
  fetch: (cursor: string | null, signal: AbortSignal) => Promise<Page<TItem>>;
  enabled?: boolean;
  /** Keep live results in the persisted cache (default). */
  persist?: boolean;
  /** Live data only: refetch this often (ms) while the app is in the foreground. */
  refetchInterval?: number;
  /** When the key changes, show the last results until the new ones load (`isPlaceholderData`). */
  keepPrevious?: boolean;
};

/** Cursor-paginated list (`{ items, nextCursor }`) from mocks or the API. */
export function useFeatureInfiniteQuery<TItem>({
  feature,
  key,
  mock,
  fetch,
  enabled,
  persist = true,
  refetchInterval,
  keepPrevious = false,
}: FeatureInfiniteQuery<TItem>) {
  const mocked = USE_MOCKS[feature];
  const mockPage = (): Page<TItem> => ({ items: mock(), nextCursor: null });
  return useInfiniteQuery<
    Page<TItem>,
    Error,
    InfiniteData<Page<TItem>, string | null>,
    QueryKey,
    string | null
  >({
    queryKey: featureKey(feature, ...key),
    queryFn: mocked ? () => mockPage() : ({ pageParam, signal }) => fetch(pageParam, signal),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor,
    initialData: mocked ? () => ({ pages: [mockPage()], pageParams: [null] }) : undefined,
    staleTime: mocked ? Infinity : undefined,
    meta: { persist: !mocked && persist },
    placeholderData: keepPrevious ? keepPreviousData : undefined,
    refetchInterval: mocked ? false : refetchInterval,
    enabled,
  });
}

/** All items of a paginated query, in order. */
export function flattenPages<T>(data: InfiniteData<Page<T>, unknown> | undefined): readonly T[] {
  return data ? data.pages.flatMap((page) => page.items) : [];
}
