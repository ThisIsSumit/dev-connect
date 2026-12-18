import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  Divider,
  PagedList,
  PostCard,
  Text,
  UnderlineTabs,
  type UnderlineTab,
} from '@/components/ui';
import { flattenPages } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import { openTag } from '@/lib/navigation';
import type { DiscoverFilters, TagCount } from '@/lib/types';
import { opacity, spacing, touchTarget } from '@/theme';

import { usePostActions } from '../../post/hooks/use-post-actions';
import { useCurrentUser } from '../../profile/api/profile';
import { UserRow } from '../../social/components/user-row';
import { type SearchType, useSearch } from '../api/search';

const TABS: readonly UnderlineTab<SearchType>[] = [
  { key: 'people', label: 'People' },
  { key: 'posts', label: 'Posts' },
  { key: 'tags', label: 'Tags' },
];

type ResultsProps = {
  /** Debounced, so empty until the first pause in typing. */
  q: string;
  filters: DiscoverFilters;
  emptyText: string;
  /** A result was opened, so the search is worth remembering. */
  onOpen: () => void;
};

export type SearchResultsProps = Omit<ResultsProps, 'emptyText'> & {
  /** The selected filter chip, for the "no results" text. */
  filterLabel?: string;
};

/** People, Posts and Tags tabs. Only the open tab searches. */
export function SearchResults({ filterLabel, ...props }: SearchResultsProps) {
  const [tab, setTab] = useState<SearchType>('people');
  const emptyText = `No ${tab} match “${props.q}”${filterLabel ? ` with the ${filterLabel} filter` : ''}.`;
  return (
    <View style={styles.root}>
      <UnderlineTabs tabs={TABS} activeKey={tab} onChange={setTab} style={styles.tabs} />
      {tab === 'people' ? (
        <People {...props} emptyText={emptyText} />
      ) : tab === 'posts' ? (
        <Posts {...props} emptyText={emptyText} />
      ) : (
        <Tags {...props} emptyText={emptyText} />
      )}
    </View>
  );
}

function People({ q, filters, emptyText, onOpen }: ResultsProps) {
  const query = useSearch('people', q, filters);
  const myId = useCurrentUser().data?.id;
  return (
    <PagedList
      data={flattenPages(query.data)}
      query={query}
      keyOf={(user) => user.id}
      extraData={myId}
      renderItem={({ item }) => <UserRow user={item} isMe={item.id === myId} onOpen={onOpen} />}
      emptyText={emptyText}
    />
  );
}

function Posts({ q, filters, emptyText, onOpen }: ResultsProps) {
  const query = useSearch('posts', q, filters);
  const { apply, cardProps } = usePostActions();
  return (
    <PagedList
      data={flattenPages(query.data).map(apply)}
      query={query}
      keyOf={(post) => post.id}
      ItemSeparatorComponent={Divider}
      renderItem={({ item }) => {
        const card = cardProps(item);
        return (
          <PostCard
            post={item}
            {...card}
            onPress={() => {
              onOpen();
              card.onPress();
            }}
            onAuthorPress={() => {
              onOpen();
              router.push({ pathname: '/user/[handle]', params: { handle: item.author.handle } });
            }}
          />
        );
      }}
      emptyText={emptyText}
    />
  );
}

function Tags({ q, filters, emptyText, onOpen }: ResultsProps) {
  const query = useSearch('tags', q, filters);
  return (
    <PagedList
      data={flattenPages(query.data)}
      query={query}
      keyOf={({ tag }) => tag}
      renderItem={({ item }) => (
        <TagRow
          item={item}
          onPress={() => {
            onOpen();
            openTag(item.tag);
          }}
        />
      )}
      emptyText={emptyText}
    />
  );
}

function TagRow({ item, onPress }: { item: TagCount; onPress: () => void }) {
  const count = `${formatNumber(item.posts)} ${item.posts === 1 ? 'post' : 'posts'}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`#${item.tag}, ${count}`}
      onPress={onPress}
      style={({ pressed }) => [styles.tag, pressed && { opacity: opacity.pressed }]}
    >
      <Text variant="project" numberOfLines={1} style={styles.tagName}>
        #{item.tag}
      </Text>
      <Text variant="caption" color="muted">
        {count}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabs: { marginTop: spacing[1.5] },
  tag: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  tagName: { flex: 1 },
});
