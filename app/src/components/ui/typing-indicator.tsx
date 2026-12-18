import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { chat, colors, radii, spacing } from '@/theme';

export type TypingIndicatorProps = {
  /** Used in the accessibility label: "Priya is typing". */
  name: string;
};

const STEP_MS = 300;

/** Three pulsing dots in a "their" bubble. Static when reduce motion is on. */
export function TypingIndicator({ name }: TypingIndicatorProps) {
  const reducedMotion = useReducedMotion();
  const a = useSharedValue(0.4);
  const b = useSharedValue(0.4);
  const c = useSharedValue(0.4);

  useEffect(() => {
    if (reducedMotion) return;
    const pulse = (v: SharedValue<number>, delay: number) =>
      v.set(
        withDelay(
          delay,
          withRepeat(
            withSequence(
              withTiming(1, { duration: STEP_MS }),
              withTiming(0.4, { duration: STEP_MS }),
            ),
            -1,
          ),
        ),
      );
    pulse(a, 0);
    pulse(b, STEP_MS / 2);
    pulse(c, STEP_MS);
    return () => {
      cancelAnimation(a);
      cancelAnimation(b);
      cancelAnimation(c);
    };
  }, [reducedMotion, a, b, c]);

  return (
    <View
      accessible
      accessibilityLabel={`${name} is typing`}
      accessibilityLiveRegion="polite"
      style={styles.bubble}
    >
      <Dot value={a} />
      <Dot value={b} />
      <Dot value={c} />
    </View>
  );
}

function Dot({ value }: { value: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ opacity: value.get() }));
  return <Animated.View style={[styles.dot, style]} />;
}

const styles = StyleSheet.create({
  bubble: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    gap: spacing[1],
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[3],
    borderRadius: chat.bubbleRadius,
    borderBottomLeftRadius: chat.bubbleTailRadius,
    backgroundColor: colors.surface2,
  },
  dot: {
    width: chat.typingDot,
    height: chat.typingDot,
    borderRadius: radii.full,
    backgroundColor: colors.muted,
  },
});
