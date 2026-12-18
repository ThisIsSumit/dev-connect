/**
 * Dev-only catalogue of every UI component and variant. Guarded by `__DEV__` in the root layout,
 * so it is unreachable in release builds. Open it with the deep link devconnect:///storybook.
 */
import { Bell, Bookmark, Heart, MessageCircle, Plus, Search, Send } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  ActionBar,
  Avatar,
  Button,
  Chip,
  CodeBlock,
  Divider,
  IconButton,
  ListRow,
  PostCard,
  RepoCard,
  Screen,
  TabBar,
  Text,
  UnderlineTabs,
  type ButtonSize,
  type ButtonVariant,
  type TabKey,
} from '@/components/ui';
import type { Post } from '@/lib/types';
import { currentUser, followSuggestions, mara, posts, repos, snippets, tomas } from '@/mocks';
import {
  avatarSizes,
  borderWidth,
  colors,
  radii,
  spacing,
  typography,
  type AvatarSize,
  type TypographyVariant,
} from '@/theme';

const TYPE_VARIANTS = Object.keys(typography) as TypographyVariant[];
const AVATAR_SIZES = Object.keys(avatarSizes).map(Number) as AvatarSize[];
const BUTTON_VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'outline', 'ghost'];
const SAMPLE_NAMES = ['Ada Byron', 'Mara Quinn', 'Tomas Novak', 'Hana Sato', 'Kofi Mensah'];
const BUTTON_SIZES: ButtonSize[] = ['sm', 'md'];
const FILTERS = ['All', 'Following', 'React Native', 'Rust', 'Design'];
const TAGS = ['#typescript', '#expo', '#rust', '#opensource'];
const MONO_VARIANTS: readonly TypographyVariant[] = [
  'handle',
  'handleLg',
  'tag',
  'meta',
  'codeMeta',
  'repo',
  'project',
  'code',
];

/** Applies the storybook's local like toggles on top of a mock post. */
function withLike(post: Post, liked: boolean): Post {
  const wasLiked = Boolean(post.viewer?.liked);
  return {
    ...post,
    viewer: { ...post.viewer, liked },
    stats: { ...post.stats, likes: post.stats.likes + (liked === wasLiked ? 0 : liked ? 1 : -1) },
  };
}

export default function StorybookScreen() {
  const [filter, setFilter] = useState('All');
  const [actions, setActions] = useState({ liked: false, reposted: false, bookmarked: true });
  const [likedPosts, setLikedPosts] = useState<Record<string, boolean>>({});
  const [following, setFollowing] = useState<Record<string, boolean>>({});
  const [tab, setTab] = useState<TabKey>('home');
  const [feedTab, setFeedTab] = useState<'for-you' | 'following' | 'qa'>('for-you');
  const toggle = (key: keyof typeof actions) => setActions((a) => ({ ...a, [key]: !a[key] }));

  return (
    <Screen scroll padded contentStyle={styles.content}>
      <Text variant="screenTitle">Storybook</Text>
      <Text variant="body" color="muted">
        Every UI component and variant. Dev builds only.
      </Text>

      <Section title="Text">
        {TYPE_VARIANTS.map((variant) => (
          <View key={variant} style={styles.typeRow}>
            <Text variant="handle" color="muted" style={styles.typeLabel}>
              {variant}
            </Text>
            <Text variant={variant}>
              {MONO_VARIANTS.includes(variant) ? '@ada_dev · 2h' : 'Ship it today'}
            </Text>
          </View>
        ))}
      </Section>

      <Section title="Avatar">
        <Label>Sizes 28 / 36 / 40 / 44 / 80</Label>
        <Row align="flex-end">
          {AVATAR_SIZES.map((size) => (
            <Avatar key={size} name="Ada Lovelace" size={size} />
          ))}
        </Row>
        <Label>Online dot</Label>
        <Row align="flex-end">
          {AVATAR_SIZES.map((size) => (
            <Avatar key={size} name="Linus Torvalds" size={size} online />
          ))}
        </Row>
        <Label>Border ring</Label>
        <Row align="flex-end">
          {AVATAR_SIZES.map((size) => (
            <Avatar key={size} name="Grace Hopper" size={size} color="surface2" ring />
          ))}
        </Row>
        <Label>Fills (picked from the name)</Label>
        <Row>
          {SAMPLE_NAMES.map((name) => (
            <Avatar key={name} name={name} size={44} online />
          ))}
        </Row>
      </Section>

      <Section title="Button">
        {BUTTON_VARIANTS.map((variant) => (
          <View key={variant} style={styles.stack}>
            <Label>{variant}</Label>
            <Row>
              {BUTTON_SIZES.map((size) => (
                <Button key={size} label={`Follow ${size}`} variant={variant} size={size} />
              ))}
              <Button label="New post" icon={Plus} variant={variant} />
              <Button label="Loading" variant={variant} loading />
              <Button label="Disabled" variant={variant} disabled />
            </Row>
          </View>
        ))}
        <Label>fullWidth</Label>
        <Button label="Open to work" fullWidth />
      </Section>

      <Section title="IconButton">
        <Label>Default · active · badges</Label>
        <Row gap={1}>
          <IconButton icon={Search} accessibilityLabel="Search" />
          <IconButton icon={Bookmark} accessibilityLabel="Saved" active />
          <IconButton icon={Heart} accessibilityLabel="Like" active activeColor="like" />
          <IconButton icon={Bell} accessibilityLabel="Notifications" badge="dot" />
          <IconButton icon={MessageCircle} accessibilityLabel="Messages" badge={3} />
          <IconButton icon={Bell} accessibilityLabel="Notifications" badge={120} />
          <IconButton icon={Send} accessibilityLabel="Send" disabled />
        </Row>
        <Label>Icon sizes sm 18 · md 20 · lg 24</Label>
        <Row gap={1}>
          <IconButton icon={Heart} accessibilityLabel="Like" iconSize="sm" />
          <IconButton icon={Heart} accessibilityLabel="Like" iconSize="md" />
          <IconButton icon={Heart} accessibilityLabel="Like" iconSize="lg" />
        </Row>
        <Label>44px touch area (outlined for reference)</Label>
        <Row>
          <View style={styles.touchOutline}>
            <IconButton icon={Bell} accessibilityLabel="Notifications" badge={8} />
          </View>
        </Row>
      </Section>

      <Section title="Chip">
        <Label>Filter (tap to select)</Label>
        <Row gap={2}>
          {FILTERS.map((label) => (
            <Chip
              key={label}
              variant="filter"
              label={label}
              selected={filter === label}
              onPress={() => setFilter(label)}
            />
          ))}
        </Row>
        <Label>Tag</Label>
        <Row gap={2}>
          {TAGS.map((label) => (
            <Chip key={label} variant="tag" label={label} />
          ))}
        </Row>
        <Label>Status</Label>
        <Row gap={2}>
          <Chip variant="status" label="Shipped" />
          <Chip variant="status" label="Open to work" />
        </Row>
      </Section>

      <Section title="Divider">
        <Label>Horizontal (divider colour)</Label>
        <Divider />
        <Label>Horizontal, inset 14 (past a 44 avatar + 12 gap), border colour</Label>
        <Divider inset={14} color="border" />
        <Label>Vertical</Label>
        <Row>
          <Text variant="handle" color="muted">
            12 posts
          </Text>
          <Divider vertical />
          <Text variant="handle" color="muted">
            340 followers
          </Text>
          <Divider vertical />
          <Text variant="handle" color="muted">
            88 following
          </Text>
        </Row>
      </Section>

      <Section title="CodeBlock">
        <Label>TypeScript, long lines scroll horizontally. Tap Copy.</Label>
        <CodeBlock {...snippets.debounce} />
        <Label>Go, no filename (falls back to the language)</Label>
        <CodeBlock code={snippets.closeAll.code} language={snippets.closeAll.language} />
      </Section>

      <Section title="RepoCard">
        <RepoCard repo={repos.tinyqueue} onPress={() => {}} />
        <RepoCard repo={repos.ferroHttp} />
        <Label>Minimal: no description, language or licence</Label>
        <RepoCard repo={{ owner: 'ada_b', name: 'dotfiles', stars: 7 }} />
      </Section>

      <Section title="ActionBar">
        <Label>Tap to toggle like · repost · bookmark</Label>
        <ActionBar
          likes={actions.liked ? 1249 : 1248}
          comments={86}
          reposts={actions.reposted ? 32 : 31}
          bookmarks={actions.bookmarked ? 410 : 409}
          liked={actions.liked}
          reposted={actions.reposted}
          bookmarked={actions.bookmarked}
          onLike={() => toggle('liked')}
          onRepost={() => toggle('reposted')}
          onBookmark={() => toggle('bookmarked')}
        />
        <Label>All active, zero counts</Label>
        <ActionBar likes={0} comments={0} reposts={0} bookmarks={0} liked reposted bookmarked />
      </Section>

      <Section title="PostCard">
        <Label>Code · repo + SHIPPED · code · image + OPEN TO WORK · repo · text only</Label>
        <Bleed>
          {posts.map((post, i) => (
            <View key={post.id}>
              {i > 0 && <Divider />}
              <PostCard
                post={withLike(post, likedPosts[post.id] ?? Boolean(post.viewer?.liked))}
                onLike={() =>
                  setLikedPosts((m) => ({
                    ...m,
                    [post.id]: !(m[post.id] ?? Boolean(post.viewer?.liked)),
                  }))
                }
              />
            </View>
          ))}
        </Bleed>
      </Section>

      <Section title="ListRow">
        <Label>Discover: follow action</Label>
        <Bleed>
          {followSuggestions.slice(0, 3).map(({ user: person, reason }) => {
            const isFollowing = Boolean(following[person.handle]);
            return (
              <ListRow
                key={person.handle}
                avatar={{ name: person.name, online: person.online }}
                title={person.name}
                handle={person.handle}
                subtitle={reason}
                onPress={() => {}}
                right={
                  <Button
                    label={isFollowing ? 'Following' : 'Follow'}
                    variant={isFollowing ? 'outline' : 'primary'}
                    size="sm"
                    onPress={() =>
                      setFollowing((f) => ({ ...f, [person.handle]: !f[person.handle] }))
                    }
                  />
                }
              />
            );
          })}
        </Bleed>
        <Label>Notifications: text and time on the right</Label>
        <Bleed>
          <ListRow
            avatar={{ name: mara.name }}
            title={`${mara.name} liked your post`}
            handle={mara.handle}
            subtitle="ferro-http 1.0 is out"
            right={
              <Text variant="meta" color="muted">
                2h
              </Text>
            }
          />
          <ListRow
            avatar={{ name: tomas.name }}
            title={`${tomas.name} followed you`}
            handle={tomas.handle}
            right={<Button label="Follow back" variant="outline" size="sm" />}
          />
        </Bleed>
      </Section>

      <Section title="UnderlineTabs">
        <Label>Tap to switch. Active: {feedTab}</Label>
        <Bleed>
          <UnderlineTabs
            tabs={[
              { key: 'for-you', label: 'For you' },
              { key: 'following', label: 'Following' },
              { key: 'qa', label: 'Q&A' },
            ]}
            activeKey={feedTab}
            onChange={setFeedTab}
          />
        </Bleed>
      </Section>

      <Section title="TabBar">
        <Label>Tap tabs to switch. Messages has 3 unread. Active: {tab}</Label>
        <Bleed>
          <TabBar
            activeTab={tab}
            onTabPress={setTab}
            onCreatePress={() => {}}
            unreadMessages={3}
            profileName={currentUser.name}
          />
        </Bleed>
      </Section>

      <Section title="Screen">
        <Text variant="body" color="textSoft">
          This page is rendered inside {'<Screen scroll padded>'}: bg colour, safe-area insets on
          all edges, 16px horizontal padding.
        </Text>
      </Section>
    </Screen>
  );
}

/** Cancels the page padding for components that bring their own 16px side padding. */
function Bleed({ children }: { children: ReactNode }) {
  return <View style={styles.bleed}>{children}</View>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="sectionTitle">{title}</Text>
      <Divider />
      <View style={styles.stack}>{children}</View>
    </View>
  );
}

function Label({ children }: { children: ReactNode }) {
  return (
    <Text variant="handle" color="muted">
      {children}
    </Text>
  );
}

function Row({
  children,
  gap = 3,
  align = 'center',
}: {
  children: ReactNode;
  gap?: keyof typeof spacing;
  align?: 'center' | 'flex-end';
}) {
  return <View style={[styles.row, { gap: spacing[gap], alignItems: align }]}>{children}</View>;
}

const styles = StyleSheet.create({
  content: {
    gap: spacing[2],
    paddingTop: spacing[4],
    paddingBottom: spacing[16],
  },
  section: {
    gap: spacing[3],
    marginTop: spacing[8],
  },
  stack: { gap: spacing[3] },
  bleed: { marginHorizontal: -spacing[4] },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  typeRow: { gap: spacing[1] },
  typeLabel: { width: '100%' },
  touchOutline: {
    borderWidth,
    borderColor: colors.border,
    borderStyle: 'dashed',
    borderRadius: radii.chipSm,
  },
});
