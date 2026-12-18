import { useEffect } from 'react';
import {
  type DimensionValue,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { colors, feed, radii, skeleton, spacing } from '@/theme';

export type PostCardSkeletonProps = {
  style?: StyleProp<ViewStyle>;
};

/**
 * A post that hasn't loaded yet: the PostCard layout (avatar, name row, two lines, actions) in
 * surface2 bars that fade gently. Hidden from screen readers; label the list around it instead.
 */
export function PostCardSkeleton({ style }: PostCardSkeletonProps) {
  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;
    pulse.value = withRepeat(
      withTiming(skeleton.minOpacity, { duration: skeleton.pulseMs }),
      -1,
      true,
    );
  }, [pulse, reduceMotion]);

  const fade = useAnimatedStyle(() => ({ opacity: pulse.value }));

  return (
    <Animated.View
      style={[styles.root, fade, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.avatar} />
      <View style={styles.content}>
        <View style={styles.header}>
          <Bar width={skeleton.widths.name} />
          <Bar width={skeleton.widths.handle} />
        </View>
        <Bar width={skeleton.widths.line} />
        <Bar width={skeleton.widths.lastLine} />
        <Bar width={skeleton.widths.actions} style={styles.actions} />
      </View>
    </Animated.View>
  );
}

function Bar({ width, style }: { width: DimensionValue; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.bar, { width }, style]} />;
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    gap: feed.avatarGap,
    paddingHorizontal: spacing[4],
    paddingTop: feed.paddingTop,
    paddingBottom: spacing[4],
  },
  avatar: {
    width: feed.avatarSize,
    height: feed.avatarSize,
    borderRadius: radii.full,
    backgroundColor: colors.surface2,
  },
  content: { flex: 1, gap: spacing[2.5], paddingTop: spacing[1] },
  header: { flexDirection: 'row', gap: spacing[2] },
  bar: { height: skeleton.barHeight, borderRadius: radii.chipSm, backgroundColor: colors.surface2 },
  actions: { marginTop: spacing[2] },
});
