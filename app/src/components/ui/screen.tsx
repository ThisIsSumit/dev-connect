import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors, spacing } from '@/theme';

export type ScreenProps = {
  children: ReactNode;
  /** Safe-area edges to inset. Drop 'bottom' on screens that sit above a tab bar. */
  edges?: readonly Edge[];
  /** Wraps the content in a vertical ScrollView. For data lists use FlashList instead. */
  scroll?: boolean;
  /** Adds the standard 16px horizontal page padding. */
  padded?: boolean;
  /** Style for the content: the ScrollView's content container when `scroll`, else the inner view. */
  contentStyle?: StyleProp<ViewStyle>;
};

const ALL_EDGES: readonly Edge[] = ['top', 'right', 'bottom', 'left'];

/** Root wrapper for every screen: app background, safe-area insets and optional scrolling. */
export function Screen({
  children,
  edges = ALL_EDGES,
  scroll = false,
  padded = false,
  contentStyle,
}: ScreenProps) {
  const padding = padded && styles.padded;

  return (
    <SafeAreaView edges={edges} style={styles.root}>
      {scroll ? (
        <ScrollView
          style={styles.root}
          contentContainerStyle={[padding, contentStyle]}
          keyboardShouldPersistTaps="handled"
          indicatorStyle="white"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.fill, padding, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  fill: { flex: 1 },
  padded: { paddingHorizontal: spacing[4] },
});
