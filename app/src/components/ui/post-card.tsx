import { Image } from 'expo-image';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { formatRelativeTime } from '@/lib/format';
import type { Post, PostAttachment, PostStatus, Repo } from '@/lib/types';
import { borderWidth, colors, feed, radii, spacing, touchTarget, typography } from '@/theme';

import { ActionBar } from './action-bar';
import { Avatar } from './avatar';
import { Chip } from './chip';
import { CodeBlock } from './code-block';
import { RepoCard } from './repo-card';
import { Text } from './text';

const STATUS_LABELS: Record<PostStatus, string> = {
  shipped: 'Shipped',
  'open-to-work': 'Open to work',
};

export type PostCardProps = {
  post: Post;
  onPress?: () => void;
  onAuthorPress?: () => void;
  onTagPress?: (tag: string) => void;
  onRepoPress?: (repo: Repo) => void;
  onLike?: () => void;
  onComment?: () => void;
  onRepost?: () => void;
  onBookmark?: () => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * Feed post. Unboxed: lay these out in a FlashList with a Divider between items.
 * Avatar left; header, body, attachment, tags and actions in the column beside it.
 */
export function PostCard({
  post,
  onPress,
  onAuthorPress,
  onTagPress,
  onRepoPress,
  onLike,
  onComment,
  onRepost,
  onBookmark,
  style,
}: PostCardProps) {
  const { author, attachment, tags, stats, viewer } = post;
  const time = formatRelativeTime(post.createdAt);

  return (
    // Root is a plain View: a pressable container would swallow the action buttons for screen readers.
    <View style={[styles.root, style]}>
      <Pressable
        disabled={!onAuthorPress}
        onPress={onAuthorPress}
        accessibilityRole={onAuthorPress ? 'button' : undefined}
        accessibilityLabel={`${author.name}'s profile`}
      >
        {/* No presence dot in the feed (design/feed.png). */}
        <Avatar name={author.name} uri={author.avatarUrl} size={feed.avatarSize} />
      </Pressable>

      <View style={styles.content}>
        <Pressable
          disabled={!onPress}
          onPress={onPress}
          accessibilityRole={onPress ? 'button' : undefined}
          accessibilityHint={onPress ? 'Opens the post' : undefined}
          style={styles.main}
        >
          {/* One line: name, then @handle · time, with any status badge at the far right. */}
          <View style={styles.header}>
            <Text variant="name" numberOfLines={1} style={styles.name}>
              {author.name}
            </Text>
            <Text variant="handle" color="muted" numberOfLines={1} style={styles.handle}>
              @{author.handle} · {time}
            </Text>
            {post.status ? (
              <Chip variant="status" label={STATUS_LABELS[post.status]} style={styles.status} />
            ) : null}
          </View>

          <Text variant="body">{post.body}</Text>
        </Pressable>

        {attachment ? <Attachment attachment={attachment} onRepoPress={onRepoPress} /> : null}

        {tags && tags.length > 0 ? (
          <View style={styles.tags}>
            {tags.map((tag) => (
              <Pressable
                key={tag}
                disabled={!onTagPress}
                onPress={() => onTagPress?.(tag)}
                accessibilityRole={onTagPress ? 'link' : undefined}
                hitSlop={tagSlop}
              >
                <Text variant="tag" color="accent">
                  #{tag}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <ActionBar
          likes={stats.likes}
          comments={stats.comments}
          reposts={stats.reposts}
          bookmarks={stats.bookmarks}
          liked={viewer?.liked}
          reposted={viewer?.reposted}
          bookmarked={viewer?.bookmarked}
          onLike={onLike}
          onComment={onComment}
          onRepost={onRepost}
          onBookmark={onBookmark}
        />
      </View>
    </View>
  );
}

const tagSlop = {
  top: (touchTarget - typography.tag.lineHeight) / 2,
  bottom: (touchTarget - typography.tag.lineHeight) / 2,
  left: spacing[1.5],
  right: spacing[1.5],
};

function Attachment({
  attachment,
  onRepoPress,
}: {
  attachment: PostAttachment;
  onRepoPress?: (repo: Repo) => void;
}) {
  switch (attachment.type) {
    case 'code':
      return (
        <CodeBlock
          code={attachment.code}
          language={attachment.language}
          filename={attachment.filename}
        />
      );
    case 'repo':
      return (
        <RepoCard
          repo={attachment.repo}
          onPress={onRepoPress ? () => onRepoPress(attachment.repo) : undefined}
        />
      );
    case 'image':
      return (
        <Image
          source={{ uri: attachment.uri }}
          accessibilityLabel={attachment.alt}
          contentFit="cover"
          transition={150}
          style={[styles.image, { aspectRatio: attachment.aspectRatio ?? feed.imageAspectRatio }]}
        />
      );
  }
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    gap: feed.avatarGap,
    paddingHorizontal: spacing[4],
    paddingTop: feed.paddingTop,
    paddingBottom: feed.paddingBottom,
  },
  content: {
    flex: 1,
    minWidth: 0,
    gap: spacing[2],
  },
  main: { gap: feed.headerGap },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1.5],
  },
  name: { flexShrink: 0, maxWidth: '60%' },
  handle: { flexShrink: 1 },
  status: { marginLeft: 'auto' },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing[3],
    rowGap: spacing[1],
  },
  image: {
    width: '100%',
    borderRadius: radii.cardSm,
    borderWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
