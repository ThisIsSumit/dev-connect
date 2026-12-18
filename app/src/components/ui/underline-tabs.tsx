import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { borderWidth, colors, opacity, radii, spacing, underlineTabs } from '@/theme';

import { Text } from './text';

export type UnderlineTab<K extends string> = { key: K; label: string };

export type UnderlineTabsProps<K extends string> = {
  tabs: readonly UnderlineTab<K>[];
  activeKey: K;
  onChange: (key: K) => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * Left-aligned text tabs, 24 apart, with an accent underline under the active label and a divider
 * below the row. Used for in-screen filters (Feed: For you / Following / Q&A), not for navigation.
 */
export function UnderlineTabs<K extends string>({
  tabs,
  activeKey,
  onChange,
  style,
}: UnderlineTabsProps<K>) {
  return (
    <View accessibilityRole="tablist" style={[styles.root, style]}>
      {tabs.map((tab) => {
        const active = tab.key === activeKey;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: active }}
            // Widen the target into the gaps so short labels (Q&A) still get 44px.
            hitSlop={{ left: underlineTabs.gap / 2, right: underlineTabs.gap / 2 }}
            onPress={() => onChange(tab.key)}
            style={({ pressed }) => [styles.tab, pressed && { opacity: opacity.pressed }]}
          >
            <Text
              variant={active ? 'tabActive' : 'tab'}
              color={active ? 'text' : 'muted'}
              numberOfLines={1}
            >
              {tab.label}
            </Text>
            {/* Exactly as wide as the label. */}
            <View style={[styles.indicator, active && styles.indicatorActive]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    gap: underlineTabs.gap,
    height: underlineTabs.height,
    paddingHorizontal: spacing[4],
    borderBottomWidth: borderWidth,
    borderBottomColor: colors.divider,
  },
  tab: {
    justifyContent: 'center',
  },
  indicator: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: underlineTabs.indicatorHeight,
    borderRadius: radii.full,
  },
  indicatorActive: { backgroundColor: colors.accent },
});
