import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Divider,
  PostCard,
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
import { useCurrentUser } from '../../profile/api/profile';
import { type FeedTab, useFeed } from '../api/feed';
import { spacing } from '@/theme';

import { ComposerRow } from '../components/composer-row';
import { FeedHeader } from '../components/feed-header';
import { useLikes } from '../hooks/use-likes';

const TABS: readonly UnderlineTab<FeedTab>[] = [
  { key: 'for-you', label: 'For you' },
  { key: 'following', label: 'Following' },
  { key: 'qa', label: 'Q&A' },
];

const EMPTY_TEXT: Record<FeedTab, string> = {
  'for-you': 'Nothing here yet.',
  following: 'Posts from people you follow show up here.',
  qa: 'No questions yet. Ask one from the composer.',
};

export default function FeedScreen() {
  const [tab, setTab] = useState<FeedTab>('for-you');
  const { apply, toggle } = useLikes();
  const listRef = useRef<FlashListRef<Post>>(null);

  const feed = useFeed(tab);
  const me = useCurrentUser().data;
  const localPosts = useLocalPosts();
  const loaded = flattenPages(feed.data);
  // Posts written here go on top of For you straight away (Q&A and Following have their own rules).
  const data = (
    tab === 'for-you' && feed.status === 'success' ? withLocalPosts(localPosts, loaded) : loaded
  ).map(apply);
  const hasUnread = useHasUnreadNotifications();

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
      <FlashList
        ref={listRef}
        data={data}
        keyExtractor={(post) => post.id}
        renderItem={({ item }) => (
          <PostCard
            post={item}
            onLike={() => toggle(item)}
            onAuthorPress={() =>
              router.push({ pathname: '/user/[handle]', params: { handle: item.author.handle } })
            }
          />
        )}
        ItemSeparatorComponent={Divider}
        ListHeaderComponent={
          me ? (
            <>
              <ComposerRow user={me} />
              <PostFailedBanner />
            </>
          ) : null
        }
        ListEmptyComponent={
          feed.status === 'success' ? (
            <View style={styles.empty}>
              <Text variant="body" color="muted" align="center">
                {EMPTY_TEXT[tab]}
              </Text>
            </View>
          ) : (
            <QueryState
              status={feed.status}
              error={feed.error}
              onRetry={() => void feed.refetch()}
            />
          )
        }
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage();
        }}
        contentContainerStyle={styles.content}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: spacing[6] },
  empty: { paddingVertical: spacing[12], paddingHorizontal: spacing[6] },
});
