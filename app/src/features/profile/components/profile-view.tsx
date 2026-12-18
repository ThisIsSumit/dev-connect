import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { CalendarDays, Link2, MapPin } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, Divider, PostCard, QueryState, Screen, Text } from '@/components/ui';
import { formatJoined } from '@/lib/format';
import type { Post, Repo, User } from '@/lib/types';
import { flattenPages } from '@/lib/api';
import { withLocalPosts } from '@/lib/stores/local-posts';
import { icon, spacing } from '@/theme';

import { useLocalPosts } from '../../post/api/posts';
import { usePostActions } from '../../post/hooks/use-post-actions';
import { useUserPosts, useUserRepos } from '../api/profile';
import { ProfileHeader, type ProfileTab } from './profile-header';
import { ProjectCard } from './project-card';

type Row =
  | { type: 'post'; key: string; post: Post }
  | { type: 'repo'; key: string; repo: Repo }
  | { type: 'about'; key: string }
  | { type: 'empty'; key: string; text: string }
  | { type: 'status'; key: string; status: 'pending' | 'error'; error: unknown; retry: () => void };

export type ProfileViewProps = {
  user: User;
  isMe: boolean;
  /** Stack screens show a back button and inset the bottom; the Profile tab doesn't. */
  asStackScreen: boolean;
};

export function ProfileView({ user, isMe, asStackScreen }: ProfileViewProps) {
  const [tab, setTab] = useState<ProfileTab>('posts');
  const { apply, cardProps } = usePostActions();
  const posts = useUserPosts(user.handle);
  const repos = useUserRepos(user.handle);

  const localPosts = useLocalPosts();
  // Your own new posts show on your profile straight away.
  const rows = buildRows(tab, user, apply, posts, repos, isMe ? localPosts : []);

  return (
    // No top inset: the cover runs up behind the status bar.
    <Screen edges={asStackScreen ? ['left', 'right', 'bottom'] : ['left', 'right']}>
      <FlashList
        data={rows}
        keyExtractor={(row) => row.key}
        getItemType={(row) => row.type}
        ListHeaderComponent={
          <ProfileHeader
            user={user}
            isMe={isMe}
            showBack={asStackScreen}
            tab={tab}
            onTabChange={setTab}
          />
        }
        contentContainerStyle={styles.list}
        renderItem={({ item, index }) => {
          switch (item.type) {
            case 'post':
              return (
                <View>
                  {index > 0 ? <Divider /> : null}
                  <PostCard
                    post={item.post}
                    {...cardProps(item.post)}
                    onAuthorPress={
                      item.post.author.id === user.id
                        ? undefined
                        : () =>
                            router.push({
                              pathname: '/user/[handle]',
                              params: { handle: item.post.author.handle },
                            })
                    }
                  />
                </View>
              );
            case 'repo':
              return (
                <View style={styles.padded}>
                  <ProjectCard repo={item.repo} />
                </View>
              );
            case 'about':
              return <About user={user} />;
            case 'empty':
              return (
                <Text variant="body" color="muted" align="center" style={styles.empty}>
                  {item.text}
                </Text>
              );
            case 'status':
              return <QueryState status={item.status} error={item.error} onRetry={item.retry} />;
          }
        }}
      />
    </Screen>
  );
}

type TabQuery = {
  status: 'pending' | 'error' | 'success';
  error: unknown;
  refetch: () => unknown;
};

/** A loading/error row while a tab's data isn't there (only when profiles are live). */
function statusRow(query: TabQuery): Row[] | null {
  if (query.status === 'success') return null;
  return [
    {
      type: 'status',
      key: 'status',
      status: query.status,
      error: query.error,
      retry: () => void query.refetch(),
    },
  ];
}

function buildRows(
  tab: ProfileTab,
  user: User,
  apply: (p: Post) => Post,
  postsQuery: ReturnType<typeof useUserPosts>,
  reposQuery: ReturnType<typeof useUserRepos>,
  localPosts: readonly Post[],
): Row[] {
  switch (tab) {
    case 'posts': {
      const pending = statusRow(postsQuery);
      if (pending) return pending;
      const mine = withLocalPosts(localPosts, flattenPages(postsQuery.data));
      return mine.length
        ? mine.map((p) => ({ type: 'post', key: p.id, post: apply(p) }))
        : [{ type: 'empty', key: 'empty', text: `@${user.handle} hasn't posted yet.` }];
    }
    case 'projects': {
      const pending = statusRow(reposQuery);
      if (pending) return pending;
      // Pinned projects first; the sort is stable, so the rest keep their order.
      const repos = [...(reposQuery.data ?? [])].sort(
        (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)),
      );
      return repos.length
        ? repos.map((r) => ({ type: 'repo', key: `${r.owner}/${r.name}`, repo: r }))
        : [{ type: 'empty', key: 'empty', text: 'No public projects yet.' }];
    }
    case 'about':
      return [{ type: 'about', key: 'about' }];
  }
}

function About({ user }: { user: User }) {
  const rows = [
    user.location ? { icon: MapPin, label: 'Location', value: user.location } : null,
    user.website ? { icon: Link2, label: 'Website', value: user.website } : null,
    {
      icon: CalendarDays,
      label: 'Member since',
      value: formatJoined(user.joinedAt).replace('Joined ', ''),
    },
  ].filter((r) => r !== null);

  return (
    <View style={styles.padded}>
      <Card>
        <Text variant="sectionTitle">About</Text>
        <Text variant="body" color="textSoft">
          {user.bio ?? user.headline}
        </Text>
        {rows.map(({ icon: Icon, label, value }) => (
          <View key={label} style={styles.aboutRow}>
            <Icon size={icon.size.sm} strokeWidth={icon.strokeWidth} color={icon.color} />
            <Text variant="caption" color="muted" style={styles.aboutLabel}>
              {label}
            </Text>
            <Text variant="caption" color="text" numberOfLines={1} style={styles.aboutValue}>
              {value}
            </Text>
          </View>
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: spacing[8] },
  padded: { paddingHorizontal: spacing[4], paddingTop: spacing[3] },
  empty: { paddingVertical: spacing[12], paddingHorizontal: spacing[6] },
  aboutRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  aboutLabel: { flex: 1 },
  aboutValue: { flex: 1, textAlign: 'right' },
});
