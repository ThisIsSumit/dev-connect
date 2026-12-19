import { Repeat } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, getInitials, Text } from '@/components/ui';
import { formatRelativeTime } from '@/lib/format';
import type { Notification } from '@/lib/types';
import {
  colors,
  icon,
  notification as tokens,
  opacity,
  radii,
  spacing,
  surfaceColors,
  touchTarget,
  typography,
  unreadDot,
} from '@/theme';

import { stackMatch } from '../../discover/components/job-card';
import { FollowButton } from '../../social/components/follow-button';
import { type BadgeType, NotificationTypeBadge } from './notification-type-badge';

/** As much of a post as fits on one line with the time. */
const SNIPPET_LENGTH = 24;

function snippet(text: string): string {
  const characters = [...text.replace(/\s+/g, ' ').trim()];
  if (characters.length <= SNIPPET_LENGTH) return `"${characters.join('')}"`;
  return `"${characters.slice(0, SNIPPET_LENGTH).join('').trimEnd()}…"`;
}

/** "12m", "Yesterday", "2d". */
function age(createdAt: string): string {
  const short = formatRelativeTime(createdAt);
  return short === '1d' ? 'Yesterday' : short;
}

const Name = ({ children }: { children: ReactNode }) => <Text variant="name">{children}</Text>;

/** A comment with its @handles in mono. */
function Quoted({ text }: { text: string }) {
  // With one group in the pattern, every other part is a handle.
  return text.split(/(?<![\w.@/-])(@[a-z0-9_.]*[a-z0-9_])/gi).map((part, i) =>
    i % 2 === 1 ? (
      <Text key={i} variant="handle" color="accent">
        {part}
      </Text>
    ) : (
      part
    ),
  );
}

type Content = {
  title: ReactNode;
  /** The comment someone mentioned you in. */
  quote?: string;
  /** The line under it. */
  meta: string;
  mono?: boolean;
  match?: boolean;
};

function describe(n: Notification, skills: readonly string[]): Content {
  const time = age(n.createdAt);
  switch (n.type) {
    case 'like':
      return {
        title: (
          <>
            <Name>{n.actor.name}</Name>
            {n.others > 0 ? (
              <>
                {' and '}
                <Name>{n.others === 1 ? '1 other' : `${n.others} others`}</Name>
              </>
            ) : null}
            {' liked your post'}
          </>
        ),
        meta: `${snippet(n.post.body)} · ${time}`,
        mono: true,
      };
    case 'repost':
      return n.others > 0
        ? {
            title: (
              <>
                Your post was reposted <Name>{n.others + 1} times</Name>
              </>
            ),
            meta: time,
          }
        : {
            title: (
              <>
                <Name>{n.actor.name}</Name> reposted your post
              </>
            ),
            meta: `${snippet(n.post.body)} · ${time}`,
            mono: true,
          };
    case 'comment':
      return {
        title: (
          <>
            <Name>{n.actor.name}</Name>
            {' commented: '}
            <Text variant="notice" color="textSoft">
              {`"${n.excerpt}"`}
            </Text>
          </>
        ),
        meta: time,
      };
    case 'mention':
      return {
        title: (
          <>
            <Name>{n.actor.name}</Name> mentioned you in a {n.source}
          </>
        ),
        quote: n.excerpt,
        meta: time,
      };
    case 'follow':
      return {
        title: (
          <>
            <Name>{n.actor.name}</Name> started following you
          </>
        ),
        meta: time,
      };
    case 'star':
      return {
        title: (
          <>
            <Name>{n.actor.name}</Name> starred{' '}
            <Name>
              {n.repo.owner}/{n.repo.name}
            </Name>
          </>
        ),
        meta: time,
      };
    case 'job': {
      const match = stackMatch(n.job, skills);
      return {
        title: (
          <>
            New job match: <Name>{n.job.title}</Name> at {n.job.company}
          </>
        ),
        meta: match > 0 ? `${match}% stack match · ${time}` : time,
        match: match > 0,
      };
    }
  }
}

function Picture({
  notification: n,
  background,
}: {
  notification: Notification;
  background: string;
}) {
  if (n.type === 'job') {
    return (
      <View
        style={[styles.picture, styles.company]}
        importantForAccessibility="no-hide-descendants"
      >
        <Text variant="name" color="bg" allowFontScaling={false}>
          {getInitials(n.job.company)}
        </Text>
      </View>
    );
  }
  if (n.type === 'repost' && n.others > 0) {
    return (
      <View style={[styles.picture, styles.reposts]}>
        <Repeat size={icon.size.md} strokeWidth={icon.strokeWidth} color={colors.success} />
      </View>
    );
  }
  const badge: BadgeType | undefined = n.type === 'comment' ? undefined : n.type;
  return (
    <View>
      <Avatar name={n.actor.name} uri={n.actor.avatarUrl} size={tokens.avatarSize} />
      {badge ? <NotificationTypeBadge type={badge} backgroundColor={background} /> : null}
    </View>
  );
}

/** One notification, as design/notifications.png draws each type. */
export function NotificationRow({
  notification: n,
  unread,
  skills,
  onPress,
  onReply,
}: {
  notification: Notification;
  unread: boolean;
  /** Yours, for a job's stack match. */
  skills: readonly string[];
  onPress: () => void;
  /** Opens the post with the keyboard up. Mentions only. */
  onReply: () => void;
}) {
  const { title, quote, meta, mono, match } = describe(n, skills);
  const background = unread ? surfaceColors.unreadRow : colors.bg;
  const follow = n.type === 'follow';
  // The design has no room for a dot beside a button, a quote or a job; the background says it too.
  const dot = unread && !follow && n.type !== 'mention' && n.type !== 'job';

  return (
    <View style={[styles.root, { backgroundColor: background }]}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          onPress={onPress}
          style={({ pressed }) => [
            styles.main,
            follow && styles.centred,
            pressed && { opacity: opacity.pressed },
          ]}
        >
          <Picture notification={n} background={background} />
          <View style={styles.text}>
            <Text variant="notice" numberOfLines={2}>
              {title}
            </Text>
            {quote === undefined ? (
              <Text
                variant={mono ? 'meta' : 'small'}
                color={match ? 'success' : 'muted'}
                numberOfLines={1}
                style={[styles.meta, (mono || match) && styles.metaLow]}
              >
                {meta}
              </Text>
            ) : (
              <View style={styles.quote}>
                <Text variant="quote" color="textSoft" numberOfLines={3}>
                  <Quoted text={quote} />
                </Text>
              </View>
            )}
          </View>
        </Pressable>
        {/* Beside the pressable, not in it, so a screen reader finds its button. */}
        {n.type === 'follow' ? (
          <View>
            <FollowButton user={n.actor} followsMe />
          </View>
        ) : null}
        {dot ? <View style={styles.dot} accessibilityLabel="Unread" /> : null}
      </View>
      {quote === undefined ? null : (
        <View style={styles.reply}>
          <Text variant="small" color="muted">
            {`${meta} · `}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={n.type === 'mention' ? `Reply to ${n.actor.name}` : 'Reply'}
            onPress={onReply}
            hitSlop={REPLY_SLOP}
            style={({ pressed }) => pressed && { opacity: opacity.pressed }}
          >
            <Text variant="small" color="muted">
              Reply
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const REPLY_SLOP = (touchTarget - typography.small.lineHeight) / 2;

const styles = StyleSheet.create({
  root: { paddingHorizontal: spacing[4], paddingVertical: spacing[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  main: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[3],
  },
  centred: { alignItems: 'center' },
  text: { flex: 1, minWidth: 0 },
  meta: { marginTop: spacing[0.5], marginBottom: tokens.textBottom },
  metaLow: { marginTop: spacing[1] },
  picture: {
    width: tokens.avatarSize,
    height: tokens.avatarSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  company: { borderRadius: radii.card, backgroundColor: colors.text },
  reposts: { borderRadius: radii.full, backgroundColor: colors.surface2 },
  quote: {
    marginTop: spacing[1.5],
    paddingHorizontal: spacing[2.5],
    paddingVertical: spacing[2],
    borderRadius: radii.cardSm,
    backgroundColor: colors.surface2,
  },
  reply: {
    flexDirection: 'row',
    marginTop: spacing[1.5],
    marginBottom: tokens.textBottom,
    paddingLeft: tokens.avatarSize + spacing[3],
  },
  dot: {
    alignSelf: 'flex-start',
    // Level with the first line.
    marginTop: (typography.notice.lineHeight - unreadDot) / 2,
    width: unreadDot,
    height: unreadDot,
    borderRadius: radii.full,
    backgroundColor: colors.accent,
  },
});
