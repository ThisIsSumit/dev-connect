import { FlashList, type FlashListProps } from '@shopify/flash-list';
import { type ReactElement, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme';

import { Button } from './button';
import { QueryState } from './query-state';
import { Text } from './text';

/** The parts of an infinite query the list drives. */
type PagedQuery = {
  status: 'pending' | 'error' | 'success';
  error: unknown;
  isPlaceholderData: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  refetch: () => Promise<unknown>;
  fetchNextPage: () => Promise<unknown>;
};

export type PagedListProps<T> = Pick<
  FlashListProps<T>,
  'renderItem' | 'ItemSeparatorComponent' | 'extraData'
> & {
  data: readonly T[];
  query: PagedQuery;
  /** An item that moved between pages while loading comes twice; it's shown once. */
  keyOf: (item: T) => string;
  emptyText: string;
  /** Replaces the spinner while the first page loads. */
  placeholder?: ReactElement;
  /** Pull to refresh. */
  refreshable?: boolean;
};

/** A cursor-paginated list with its loading, empty, error and load-more states. */
export function PagedList<T>({
  data,
  query,
  keyOf,
  emptyText,
  placeholder,
  refreshable = false,
  ...list
}: PagedListProps<T>) {
  const [refreshing, setRefreshing] = useState(false);
  const refresh = () => {
    setRefreshing(true);
    void query.refetch().finally(() => setRefreshing(false));
  };
  const items = [...new Map(data.map((item) => [keyOf(item), item])).values()];
  const loading = query.status === 'pending' || query.isPlaceholderData;

  return (
    <FlashList
      {...list}
      data={items}
      keyExtractor={keyOf}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={
        refreshable ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.muted}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surface}
          />
        ) : undefined
      }
      ListEmptyComponent={
        loading ? (
          (placeholder ?? <QueryState status="pending" />)
        ) : query.status === 'error' ? (
          <QueryState status="error" error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <Text variant="body" color="muted" align="center" style={styles.empty}>
            {emptyText}
          </Text>
        )
      }
      ListFooterComponent={
        query.isFetchingNextPage ? (
          <QueryState status="pending" />
        ) : query.isFetchNextPageError ? (
          <View style={styles.retry} accessibilityLiveRegion="polite">
            <Text variant="caption" color="muted" style={styles.retryText}>
              {"Couldn't load more."}
            </Text>
            <Button
              label="Retry"
              variant="outline"
              size="sm"
              onPress={() => void query.fetchNextPage()}
            />
          </View>
        ) : null
      }
      onEndReached={() => {
        // Not after a failed page: the Retry row asks first, instead of failing in a loop.
        if (query.hasNextPage && !query.isFetchingNextPage && !query.isFetchNextPageError) {
          void query.fetchNextPage();
        }
      }}
      contentContainerStyle={styles.content}
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: spacing[8] },
  empty: { paddingVertical: spacing[12], paddingHorizontal: spacing[6] },
  retry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  retryText: { flex: 1 },
});
