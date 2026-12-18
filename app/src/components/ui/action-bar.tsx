import { Bookmark, Heart, MessageSquare, Repeat, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { formatCount } from '@/lib/format';
import {
  actionBar,
  colors,
  icon,
  likeAnimation,
  opacity,
  touchTarget,
  type ColorToken,
} from '@/theme';

import { Text } from './text';

export type ActionBarProps = {
  likes: number;
  comments: number;
  reposts: number;
  /** Not shown (design/feed.png has no bookmark count); used in the accessibility label. */
  bookmarks: number;
  liked?: boolean;
  reposted?: boolean;
  bookmarked?: boolean;
  onLike?: () => void;
  onComment?: () => void;
  onRepost?: () => void;
  onBookmark?: () => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * Like · comment · repost with counts, then a bookmark at the far right. 40px tall, 44px targets.
 * The first three sit up to 52 apart and close up when counts are long.
 */
export function ActionBar({
  likes,
  comments,
  reposts,
  bookmarks,
  liked = false,
  reposted = false,
  bookmarked = false,
  onLike,
  onComment,
  onRepost,
  onBookmark,
  style,
}: ActionBarProps) {
  return (
    <View style={[styles.root, style]}>
      <Action
        icon={Heart}
        count={likes}
        noun="like"
        verb={liked ? 'Unlike' : 'Like'}
        active={liked}
        activeColor="like"
        filled
        pop
        onPress={onLike}
      />
      <View style={styles.gap} />
      <Action
        icon={MessageSquare}
        count={comments}
        noun="comment"
        verb="Comment"
        onPress={onComment}
      />
      <View style={styles.gap} />
      <Action
        icon={Repeat}
        count={reposts}
        noun="repost"
        verb={reposted ? 'Undo repost' : 'Repost'}
        active={reposted}
        activeColor="success"
        onPress={onRepost}
      />
      <View style={styles.fill} />
      <Action
        icon={Bookmark}
        count={bookmarks}
        noun="bookmark"
        verb={bookmarked ? 'Remove bookmark' : 'Bookmark'}
        active={bookmarked}
        activeColor="accent"
        filled
        hideCount
        onPress={onBookmark}
      />
    </View>
  );
}

type ActionProps = {
  icon: LucideIcon;
  count: number;
  noun: string;
  verb: string;
  active?: boolean;
  activeColor?: ColorToken;
  /** Fill the icon when active (heart, bookmark). */
  filled?: boolean;
  /** Scale the icon up briefly when pressed into the active state (like). */
  pop?: boolean;
  /** Icon only, centred in a 44px slot. */
  hideCount?: boolean;
  onPress?: () => void;
};

const slop = Math.max(0, (touchTarget - actionBar.height) / 2);

function Action({
  icon: Icon,
  count,
  noun,
  verb,
  active = false,
  activeColor = 'accent',
  filled = false,
  pop = false,
  hideCount = false,
  onPress,
}: ActionProps) {
  const color = active ? colors[activeColor] : icon.color;
  const scale = useSharedValue(1);
  const reducedMotion = useReducedMotion();
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  // Animate from the press, not from the `active` prop: FlashList recycles rows, so a prop change
  // can mean "this row now shows a different post" rather than "the user just liked this".
  const handlePress = () => {
    if (pop && !active && !reducedMotion) {
      scale.set(
        withSequence(
          withTiming(likeAnimation.scale, { duration: likeAnimation.upMs }),
          withTiming(1, { duration: likeAnimation.downMs }),
        ),
      );
    }
    onPress?.();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${verb}, ${count} ${noun}${count === 1 ? '' : 's'}`}
      accessibilityState={{ selected: active }}
      hitSlop={{ top: slop, bottom: slop }}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.action,
        hideCount && styles.iconOnly,
        pressed && { opacity: opacity.pressed },
      ]}
    >
      <Animated.View style={iconStyle}>
        <Icon
          size={icon.size.xsm}
          strokeWidth={icon.strokeWidth}
          color={color}
          fill={active && filled ? color : 'none'}
        />
      </Animated.View>
      {hideCount ? null : (
        <Text variant="small" color={active ? activeColor : 'muted'}>
          {formatCount(count)}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    height: actionBar.height,
    flexDirection: 'row',
    alignItems: 'center',
  },
  // `maxGap` wide, but these give way first when counts are long or the screen is narrow.
  gap: { flexBasis: actionBar.maxGap, flexShrink: 1 },
  fill: { flexGrow: 1 },
  action: {
    height: actionBar.height,
    flexDirection: 'row',
    alignItems: 'center',
    gap: actionBar.countGap,
  },
  iconOnly: { width: touchTarget, justifyContent: 'center' },
});
