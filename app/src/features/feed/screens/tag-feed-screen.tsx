import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import {
  Divider,
  HeaderBar,
  PagedList,
  PostCard,
  PostCardSkeleton,
  Screen,
  Text,
} from '@/components/ui';
import { flattenPages } from '@/lib/api';
import { openTag } from '@/lib/navigation';

import { usePostActions } from '../../post/hooks/use-post-actions';
import { useTagFeed } from '../api/feed';

const SKELETONS = 3;

/** /tag/[tag]: every post with a tag, newest first. */
export function TagFeedScreen() {
  const { tag } = useLocalSearchParams<{ tag: string }>();
  const query = useTagFeed(tag);
  const { apply, cardProps } = usePostActions();
  return (
    <Screen>
      <HeaderBar divider>
        <Text variant="project" numberOfLines={1} accessibilityRole="header">
          #{tag}
        </Text>
      </HeaderBar>
      <PagedList
        data={flattenPages(query.data).map(apply)}
        query={query}
        keyOf={(post) => post.id}
        ItemSeparatorComponent={Divider}
        renderItem={({ item }) => (
          <PostCard
            post={item}
            {...cardProps(item)}
            onTagPress={(other) => {
              // This one is already open.
              if (other !== tag) openTag(other);
            }}
            onAuthorPress={() =>
              router.push({ pathname: '/user/[handle]', params: { handle: item.author.handle } })
            }
          />
        )}
        emptyText={`No posts with #${tag} yet.`}
        placeholder={
          <View accessibilityRole="progressbar" accessibilityLabel="Loading posts">
            {Array.from({ length: SKELETONS }, (_, i) => (
              <PostCardSkeleton key={i} />
            ))}
          </View>
        }
        refreshable
      />
    </Screen>
  );
}
