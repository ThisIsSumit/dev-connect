import { useEffect } from 'react';
import { AccessibilityInfo, Platform, StyleSheet } from 'react-native';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { FadeIn, FadeOut, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { borderWidth, colors, radii, spacing, tabBar, toast } from '@/theme';

import { Text } from './text';

type ToastState = {
  /** Changes with every toast, so the same message twice still restarts the timer. */
  id: number;
  message: string | null;
  show: (message: string) => void;
  hide: (id: number) => void;
};

const useToastStore = create<ToastState>()((set) => ({
  id: 0,
  message: null,
  show: (message) => set((s) => ({ id: s.id + 1, message })),
  hide: (id) => set((s) => (s.id === id ? { message: null } : s)),
}));

/**
 * Shows a short confirmation at the bottom of the screen for two seconds. A new toast replaces the
 * one on screen. Callable from anywhere, including outside components.
 */
export function showToast(message: string): void {
  useToastStore.getState().show(message);
  // Android reads the live region below; iOS needs to be told.
  if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
}

/** Renders the current toast. Mount once, inside KeyboardProvider, after the navigator. */
export function ToastHost() {
  const { id, message, hide } = useToastStore();
  const insets = useSafeAreaInsets();
  // Rides up with the keyboard (height is negative while it's open), so it's never hidden behind it.
  const { height } = useReanimatedKeyboardAnimation();
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: height.get() }] }));

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => hide(id), toast.durationMs);
    return () => clearTimeout(timer);
  }, [id, message, hide]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.host,
        { bottom: Math.max(insets.bottom, tabBar.minBottom) + toast.bottomOffset },
        lift,
      ]}
    >
      {message ? (
        <Animated.View
          key={id}
          entering={FadeIn}
          exiting={FadeOut}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={styles.toast}
        >
          <Text variant="bodySm" align="center">
            {message}
          </Text>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: spacing[4],
    right: spacing[4],
    alignItems: 'center',
  },
  toast: {
    maxWidth: toast.maxWidth,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2.5],
    borderRadius: radii.full,
    borderWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
  },
});
