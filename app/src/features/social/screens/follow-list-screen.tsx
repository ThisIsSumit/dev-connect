import { FlashList } from '@shopify/flash-list';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, StyleSheet } from 'react-native';

import { HeaderBar, QueryState, Screen, Text } from '@/components/ui';
import { flattenPages } from '@/lib/api';
import { colors, spacing } from '@/theme';

import { InlineError } from '../../feed/components/inline-error';
import { useCurrentUser } from '../../profile/api/profile';
import { type FollowList, useFollowList } from '../api/follow';
import { UserRow } from '../components/user-row';

const COPY: Record<FollowList, { title: string; mine: string; theirs: (h: string) => string }> = {
  followers: {
    title: 'Followers',
    mine: 'No followers yet. Post something you learned this week.',
    theirs: (handle) => `No one follows @${handle} yet.`,
  },
  following: {
    title: 'Following',
    mine: "You're not following anyone yet. Find developers in Discover.",
    theirs: (handle) => `@${handle} isn't following anyone yet.`,
  },
};

/** user/[handle]/followers and /following, opened from the counts on a profile. */
export function FollowListScreen({ list }: { list: FollowList }) {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  const me = useCurrentUser().data;
  const people = useFollowList(handle, list);
  const [refreshing, setRefreshing] = useState(false);
  const copy = COPY[list];

  const refresh = async () => {
    setRefreshing(true);
    try {
      await people.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <Screen>
      <HeaderBar title={copy.title} divider />
      <FlashList
        data={flattenPages(people.data)}
        keyExtractor={(user) => user.id}
        extraData={me?.id}
        renderItem={({ item }) => <UserRow user={item} isMe={item.id === me?.id} />}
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
          people.status === 'success' ? (
            <Text variant="body" color="muted" align="center" style={styles.empty}>
              {handle === me?.handle ? copy.mine : copy.theirs(handle)}
            </Text>
          ) : (
            <QueryState
              status={people.status}
              error={people.error}
              onRetry={() => void people.refetch()}
            />
          )
        }
        ListFooterComponent={
          people.isFetchingNextPage ? (
            <QueryState status="pending" />
          ) : people.isFetchNextPageError ? (
            <InlineError
              message="Couldn't load more people."
              onRetry={() => void people.fetchNextPage()}
            />
          ) : null
        }
        onEndReached={() => {
          if (people.hasNextPage && !people.isFetchingNextPage && !people.isFetchNextPageError) {
            void people.fetchNextPage();
          }
        }}
        contentContainerStyle={styles.content}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: spacing[2], paddingBottom: spacing[8] },
  empty: { paddingVertical: spacing[12], paddingHorizontal: spacing[6] },
});
