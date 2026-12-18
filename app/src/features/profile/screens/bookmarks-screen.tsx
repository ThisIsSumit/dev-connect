import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';

import {
  Divider,
  HeaderBar,
  PostCard,
  PostCardSkeleton,
  QueryState,
  Screen,
  Text,
} from '@/components/ui';
import { flattenPages } from '@/lib/api';
import { colors, spacing } from '@/theme';

import { InlineError } from '../../feed/components/inline-error';
import { useBookmarks } from '../../post/api/engagement';
import { usePostActions } from '../../post/hooks/use-post-actions';

const SKELETONS = 3;

/** /bookmarks, opened from your profile: the posts you saved, most recently saved first. */
export function BookmarksScreen() {
  const { apply, cardProps } = usePostActions();
  const bookmarks = useBookmarks();
  const [refreshing, setRefreshing] = useState(false);
  // Un-bookmarking here takes the post off the list straight away.
  const data = flattenPages(bookmarks.data)
    .map(apply)
    .filter((post) => post.viewer?.bookmarked);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await bookmarks.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <Screen>
      <HeaderBar title="Bookmarks" divider />
      <FlashList
        data={data}
        keyExtractor={(post) => post.id}
        renderItem={({ item }) => (
          <PostCard
            post={item}
            {...cardProps(item)}
            onAuthorPress={() =>
              router.push({ pathname: '/user/[handle]', params: { handle: item.author.handle } })
            }
          />
        )}
        ItemSeparatorComponent={Divider}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            tintColor={colors.muted}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surface}
          />
        }
        ListEmptyComponent={
          bookmarks.status === 'pending' ? (
            <View accessibilityRole="progressbar" accessibilityLabel="Loading bookmarks">
              {Array.from({ length: SKELETONS }, (_, i) => (
                <PostCardSkeleton key={i} />
              ))}
            </View>
          ) : bookmarks.status === 'error' ? (
            <QueryState
              status="error"
              error={bookmarks.error}
              onRetry={() => void bookmarks.refetch()}
            />
          ) : (
            <Text variant="body" color="muted" align="center" style={styles.empty}>
              No bookmarks yet. Tap the bookmark on a post to save it here.
            </Text>
          )
        }
        ListFooterComponent={
          bookmarks.isFetchingNextPage ? (
            <PostCardSkeleton />
          ) : bookmarks.isFetchNextPageError ? (
            <InlineError
              message="Couldn't load more bookmarks."
              onRetry={() => void bookmarks.fetchNextPage()}
            />
          ) : null
        }
        onEndReached={() => {
          if (
            bookmarks.hasNextPage &&
            !bookmarks.isFetchingNextPage &&
            !bookmarks.isFetchNextPageError
          ) {
            void bookmarks.fetchNextPage();
          }
        }}
        contentContainerStyle={styles.content}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: spacing[8] },
  empty: { paddingVertical: spacing[12], paddingHorizontal: spacing[6] },
});
