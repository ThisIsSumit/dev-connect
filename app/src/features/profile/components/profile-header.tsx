import { router } from 'expo-router';
import {
  Bookmark,
  Camera,
  ChevronLeft,
  Ellipsis,
  ImagePlus,
  Link2,
  type LucideIcon,
} from 'lucide-react-native';
import { ActivityIndicator, Linking, Pressable, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Avatar,
  Button,
  Chip,
  ContributionGraph,
  Text,
  UnderlineTabs,
  type UnderlineTab,
} from '@/components/ui';
import { formatJoined, formatNumber } from '@/lib/format';
import { useFollowerCount } from '@/lib/stores/follow';
import type { User } from '@/lib/types';
import {
  borderWidth,
  colors,
  icon,
  opacity,
  profile,
  radii,
  spacing,
  surfaceColors,
  touchTarget,
  typography,
} from '@/theme';

import { useChatIdWith } from '../../messages/api/messages';
import { FollowButton } from '../../social/components/follow-button';
import { useContributions, useUserRepos } from '../api/profile';
import { useProfileImage } from '../api/profile-images';
import { CoverImage } from './cover-image';
import { SaveFailedBanner } from './save-failed-banner';

export type ProfileTab = 'posts' | 'projects' | 'about';

export const PROFILE_TABS: readonly UnderlineTab<ProfileTab>[] = [
  { key: 'posts', label: 'Posts' },
  { key: 'projects', label: 'Projects' },
  { key: 'about', label: 'About' },
];

export type ProfileHeaderProps = {
  user: User;
  isMe: boolean;
  /** Shows a back button over the cover. */
  showBack: boolean;
  tab: ProfileTab;
  onTabChange: (tab: ProfileTab) => void;
};

export function ProfileHeader({ user, isMe, showBack, tab, onTabChange }: ProfileHeaderProps) {
  const insets = useSafeAreaInsets();
  const followers = useFollowerCount(user);
  const contributions = useContributions(user).data;
  const projects = useUserRepos(user.handle).data?.length ?? 0;
  const chatId = useChatIdWith(user);
  const coverImage = useProfileImage('cover');

  const share = () => {
    void Share.share({ message: `${user.name} (@${user.handle}) on DevConnect` });
  };

  // Your own profile: Settings (account, sharing, sign out). Anyone else's: share.
  const more = () => (isMe ? router.push('/settings') : share());

  return (
    <View>
      {/* The cover runs up behind the status bar; its buttons sit below it. */}
      <View style={{ height: insets.top + profile.coverHeight }}>
        <CoverImage uri={user.coverUrl} dotsOffsetY={insets.top} style={StyleSheet.absoluteFill} />
        <View style={[styles.coverButtons, { top: insets.top + profile.coverButtonInset }]}>
          {showBack ? (
            <CoverButton
              icon={ChevronLeft}
              iconSize={icon.size.lg}
              accessibilityLabel="Back"
              onPress={() => router.back()}
            />
          ) : (
            <View />
          )}
          <View style={styles.coverButtonGroup}>
            {isMe ? (
              <>
                <CoverButton
                  icon={ImagePlus}
                  iconSize={icon.size.md}
                  accessibilityLabel="Change cover image"
                  busy={coverImage.busy}
                  onPress={coverImage.change}
                />
                <CoverButton
                  icon={Bookmark}
                  iconSize={icon.size.md}
                  accessibilityLabel="Bookmarks"
                  onPress={() => router.push('/bookmarks')}
                />
              </>
            ) : null}
            <CoverButton
              icon={Ellipsis}
              iconSize={icon.size.md}
              accessibilityLabel={isMe ? 'Settings' : 'More options'}
              onPress={more}
            />
          </View>
        </View>
      </View>

      <View style={styles.body}>
        <View style={styles.avatarRow}>
          <View style={styles.avatarRing}>
            {isMe ? (
              <MyAvatar user={user} />
            ) : (
              <Avatar name={user.name} uri={user.avatarUrl} size={profile.avatarSize} />
            )}
          </View>
          <View style={styles.actions}>
            {isMe ? (
              <Button
                label="Edit profile"
                variant="secondary"
                size="md"
                onPress={() => router.push('/edit-profile')}
              />
            ) : (
              <>
                <Button
                  label="Message"
                  variant="secondary"
                  size="md"
                  disabled={!chatId}
                  onPress={() =>
                    chatId && router.push({ pathname: '/chat/[id]', params: { id: chatId } })
                  }
                />
                <FollowButton user={user} size="md" />
              </>
            )}
          </View>
        </View>

        {isMe ? <SaveFailedBanner /> : null}

        <View style={styles.nameRow}>
          <Text variant="title" accessibilityRole="header" numberOfLines={1} style={styles.shrink}>
            {user.name}
          </Text>
          {user.openToWork ? <Chip variant="status" label="Open to work" /> : null}
        </View>
        <Text variant="handleLg" color="muted" style={styles.handle}>
          @{user.handle}
        </Text>

        {user.bio ? (
          <Text variant="bodySm" color="textSoft" style={styles.bio}>
            {user.bio}
          </Text>
        ) : null}

        <View style={styles.links}>
          {user.website ? <WebsiteLink url={user.website} /> : null}
          <Text variant="caption" color="muted">
            {formatJoined(user.joinedAt)}
          </Text>
        </View>

        <View style={styles.stats}>
          <Stat
            value={followers}
            label={followers === 1 ? 'follower' : 'followers'}
            onPress={() =>
              router.push({
                pathname: '/user/[handle]/followers',
                params: { handle: user.handle },
              })
            }
          />
          <Stat
            value={user.stats.following}
            label="following"
            onPress={() =>
              router.push({
                pathname: '/user/[handle]/following',
                params: { handle: user.handle },
              })
            }
          />
          <Stat value={projects} label={projects === 1 ? 'project' : 'projects'} />
        </View>

        {user.skills.length > 0 ? (
          <View style={styles.skills}>
            {user.skills.map((skill) => (
              <Chip key={skill} variant="tag" label={skill} />
            ))}
          </View>
        ) : null}

        {contributions ? (
          <ContributionGraph
            levels={contributions.levels}
            total={contributions.total}
            style={styles.graph}
          />
        ) : null}
      </View>

      <UnderlineTabs
        tabs={PROFILE_TABS}
        activeKey={tab}
        onChange={onTabChange}
        style={styles.tabs}
      />
    </View>
  );
}

/** Your own photo: pressing it picks a new one. */
function MyAvatar({ user }: { user: User }) {
  const { busy, change } = useProfileImage('avatar');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Change profile photo"
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={change}
      style={({ pressed }) => pressed && { opacity: opacity.pressed }}
    >
      <Avatar name={user.name} uri={user.avatarUrl} size={profile.avatarSize} />
      <View style={styles.cameraBadge}>
        {busy ? (
          <ActivityIndicator size="small" color={colors.text} />
        ) : (
          <Camera size={icon.size.xs} strokeWidth={icon.strokeWidth} color={colors.text} />
        )}
      </View>
    </Pressable>
  );
}

/** Round 44pt button over the cover, on a translucent background. */
function CoverButton({
  icon: Icon,
  iconSize,
  accessibilityLabel,
  busy = false,
  onPress,
}: {
  icon: LucideIcon;
  iconSize: number;
  accessibilityLabel: string;
  /** Shows a spinner and ignores presses. */
  busy?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.coverButton, pressed && { opacity: opacity.pressed }]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={colors.text} />
      ) : (
        <Icon size={iconSize} strokeWidth={icon.strokeWidth} color={colors.text} />
      )}
    </Pressable>
  );
}

function WebsiteLink({ url }: { url: string }) {
  const href = /^https?:\/\//.test(url) ? url : `https://${url}`;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={url}
      hitSlop={spacing[3]}
      onPress={() => void Linking.openURL(href)}
      style={({ pressed }) => [styles.website, pressed && { opacity: opacity.pressed }]}
    >
      <Link2 size={icon.size.xs} strokeWidth={icon.strokeWidth} color={icon.color} />
      <Text variant="caption" color="accent">
        {url.replace(/^https?:\/\//, '')}
      </Text>
    </Pressable>
  );
}

/** "1,284 followers". With `onPress` it's a button that looks the same. */
function Stat({ value, label, onPress }: { value: number; label: string; onPress?: () => void }) {
  const text = (
    <Text variant="bodySm" color="muted">
      <Text variant="name">{formatNumber(value)}</Text> {label}
    </Text>
  );
  if (!onPress) return text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${formatNumber(value)} ${label}`}
      hitSlop={{ top: statSlop, bottom: statSlop, left: spacing[2], right: spacing[2] }}
      onPress={onPress}
      style={({ pressed }) => pressed && { opacity: opacity.pressed }}
    >
      {text}
    </Pressable>
  );
}

const statSlop = (touchTarget - typography.bodySm.lineHeight) / 2;

const AVATAR_LIFT = profile.avatarOverlap + profile.avatarRing;

const styles = StyleSheet.create({
  coverButtons: {
    position: 'absolute',
    left: profile.coverButtonInset,
    right: profile.coverButtonInset,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  coverButtonGroup: { flexDirection: 'row', gap: spacing[2] },
  coverButton: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: surfaceColors.coverButton,
  },
  body: { paddingHorizontal: spacing[4] },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: -AVATAR_LIFT,
  },
  avatarRing: {
    padding: profile.avatarRing,
    borderRadius: radii.full,
    backgroundColor: colors.bg,
  },
  cameraBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: profile.cameraBadgeSize,
    height: profile.cameraBadgeSize,
    borderRadius: radii.full,
    borderWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface2,
  },
  // Buttons line up with the avatar's bottom edge, not its ring's.
  actions: { flexDirection: 'row', gap: spacing[2], paddingBottom: profile.avatarRing },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    marginTop: spacing[2],
  },
  shrink: { flexShrink: 1 },
  handle: { marginTop: spacing[0.5] },
  bio: { marginTop: spacing[2.5] },
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing[4],
    rowGap: spacing[2],
    marginTop: spacing[2],
  },
  website: { flexDirection: 'row', alignItems: 'center', gap: spacing[1.5] },
  stats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing[5],
    marginTop: spacing[2],
  },
  skills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1.5], marginTop: spacing[2] },
  graph: { marginTop: spacing[2.5] },
  tabs: { marginTop: spacing[1.5] },
});
