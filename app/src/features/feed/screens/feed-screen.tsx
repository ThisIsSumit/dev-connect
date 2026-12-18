import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { router, useIsFocused } from 'expo-router';
import { useRef, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';

import {
  Button,
  Divider,
  PostCard,
  PostCardSkeleton,
  QueryState,
  Screen,
  Text,
  UnderlineTabs,
  type UnderlineTab,
} from '@/components/ui';
import { flattenPages } from '@/lib/api';
import { withLocalPosts } from '@/lib/stores/local-posts';
import type { Post } from '@/lib/types';

import { useHasUnreadNotifications } from '../../notifications/api/notifications';
import { useLocalPosts } from '../../post/api/posts';
import { PostFailedBanner } from '../../post/components/post-failed-banner';
import { usePostActions } from '../../post/hooks/use-post-actions';
import { useCurrentUser } from '../../profile/api/profile';
import { type FeedTab, useFeed, useNewPostsCount } from '../api/feed';
import { colors, spacing } from '@/theme';

import { ComposerRow } from '../components/composer-row';
import { FeedHeader } from '../components/feed-header';
import { InlineError } from '../components/inline-error';
import { NewPostsPill } from '../components/new-posts-pill';

const TABS: readonly UnderlineTab<FeedTab>[] = [
  { key: 'for-you', label: 'For you' },
  { key: 'following', label: 'Following' },
  { key: 'qa', label: 'Q&A' },
];

const EMPTY_TEXT: Record<FeedTab, string> = {
  'for-you': 'Nothing here yet. Share what you shipped and it will show up here.',
  following: 'Posts from people you follow show up here. Follow a few developers to get started.',
  qa: 'No questions yet. Ask one from the composer.',
};

/** Placeholders while the first page loads. */
const SKELETONS = 4;

export default function FeedScreen() {
  const [tab, setTab] = useState<FeedTab>('for-you');
  const { apply, cardProps } = usePostActions();
  const listRef = useRef<FlashListRef<Post>>(null);

  const feed = useFeed(tab);
  const isFocused = useIsFocused();
  const newPosts = useNewPostsCount(tab, feed.asOf, isFocused && feed.status === 'success');
  const [refreshing, setRefreshing] = useState(false);
  const me = useCurrentUser().data;
  const localPosts = useLocalPosts();
  const loaded = flattenPages(feed.data);
  // Posts written here go on top of For you straight away (Q&A and Following have their own rules).
  const data = (
    tab === 'for-you' && feed.status === 'success' ? withLocalPosts(localPosts, loaded) : loaded
  ).map(apply);
  const hasUnread = useHasUnreadNotifications();

  const refresh = async () => {
    setRefreshing(true);
    try {
      await feed.refresh();
    } finally {
      setRefreshing(false);
    }
  };

  const showNewPosts = () => {
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
    void refresh();
  };

  const changeTab = (next: FeedTab) => {
    if (next === tab) {
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
      return;
    }
    setTab(next);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  };

  return (
    <Screen edges={['top', 'left', 'right']}>
      <FeedHeader hasUnreadNotifications={hasUnread} />
      <UnderlineTabs tabs={TABS} activeKey={tab} onChange={changeTab} />
      <View style={styles.list}>
        <FlashList
          ref={listRef}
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
          ListHeaderComponent={
            <>
              {me ? (
                <>
                  <ComposerRow user={me} />
                  <PostFailedBanner />
                </>
              ) : null}
              {feed.isRefetchError && data.length > 0 && !refreshing ? (
                <InlineError message="Couldn't refresh the feed." onRetry={() => void refresh()} />
              ) : null}
            </>
          }
          ListEmptyComponent={
            feed.status === 'pending' ? (
              <View accessibilityRole="progressbar" accessibilityLabel="Loading posts">
                {Array.from({ length: SKELETONS }, (_, i) => (
                  <PostCardSkeleton key={i} />
                ))}
              </View>
            ) : feed.status === 'error' ? (
              <QueryState status="error" error={feed.error} onRetry={() => void feed.refetch()} />
            ) : (
              <View style={styles.empty}>
                <Text variant="body" color="muted" align="center">
                  {EMPTY_TEXT[tab]}
                </Text>
                {tab === 'following' ? (
                  // Button hugs its label (alignSelf: flex-start); the wrapper lets the box centre it.
                  <View>
                    <Button
                      label="Find developers"
                      variant="outline"
                      size="sm"
                      onPress={() => router.push('/discover')}
                    />
                  </View>
                ) : null}
              </View>
            )
          }
          ListFooterComponent={
            feed.isFetchingNextPage ? (
              <PostCardSkeleton />
            ) : feed.isFetchNextPageError ? (
              <InlineError
                message="Couldn't load more posts."
                onRetry={() => void feed.fetchNextPage()}
              />
            ) : null
          }
          onEndReached={() => {
            // Not after a failed page: the Retry row asks first, instead of retrying in a loop.
            if (feed.hasNextPage && !feed.isFetchingNextPage && !feed.isFetchNextPageError) {
              void feed.fetchNextPage();
            }
          }}
          contentContainerStyle={styles.content}
        />
        {newPosts > 0 && !refreshing ? (
          <NewPostsPill count={newPosts} onPress={showNewPosts} />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { paddingBottom: spacing[6] },
  empty: {
    alignItems: 'center',
    gap: spacing[4],
    paddingVertical: spacing[12],
    paddingHorizontal: spacing[6],
  },
});
