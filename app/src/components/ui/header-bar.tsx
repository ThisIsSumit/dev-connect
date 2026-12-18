import { router } from 'expo-router';
import { ChevronLeft, X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { borderWidth, colors, header, icon, spacing, touchTarget } from '@/theme';

import { IconButton } from './icon-button';
import { Text } from './text';

export type HeaderBarProps = {
  /** Shows a back button. Defaults to router.back(). Pass `false` to hide. */
  onBack?: (() => void) | false;
  /** `close` draws an X (full-screen modals) instead of the back chevron. */
  dismiss?: 'back' | 'close';
  title?: string;
  /** Replaces the title, e.g. an avatar + name block in chat. */
  children?: ReactNode;
  right?: ReactNode;
  /** Draws a divider under the bar. */
  divider?: boolean;
  style?: StyleProp<ViewStyle>;
};

// Puts the back icon's edge on the 16px page margin.
const EDGE = spacing[4] - (touchTarget - icon.size.lg) / 2;

/** Stack-screen header: back button, title (or custom content) and a right slot. */
export function HeaderBar({
  onBack,
  dismiss = 'back',
  title,
  children,
  right,
  divider = false,
  style,
}: HeaderBarProps) {
  const back = onBack === false ? null : (onBack ?? (() => router.back()));
  return (
    <View style={[styles.root, divider && styles.divider, style]}>
      {back ? (
        <IconButton
          icon={dismiss === 'close' ? X : ChevronLeft}
          iconSize="lg"
          accessibilityLabel={dismiss === 'close' ? 'Close' : 'Back'}
          onPress={back}
        />
      ) : null}
      <View style={[styles.center, !back && styles.noBack]}>
        {children ??
          (title ? (
            <Text variant="sectionTitle" numberOfLines={1} accessibilityRole="header">
              {title}
            </Text>
          ) : null)}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    height: header.height,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: EDGE,
    paddingRight: EDGE,
  },
  divider: { borderBottomWidth: borderWidth, borderBottomColor: colors.divider },
  center: { flex: 1, minWidth: 0 },
  noBack: { paddingLeft: spacing[4] - EDGE },
  right: { flexDirection: 'row', alignItems: 'center' },
});
