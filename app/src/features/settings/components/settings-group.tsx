import { ChevronRight } from 'lucide-react-native';
import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Divider, Text } from '@/components/ui';
import { borderWidth, colors, icon, opacity, radii, settings, spacing } from '@/theme';

/** A titled section of the Settings screen. */
export function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="sectionTitle" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** One bordered card of rows, with dividers between them. */
export function SettingsCard({ children }: { children: ReactNode }) {
  const rows = Children.toArray(children);
  return (
    <View style={styles.card}>
      {rows.map((row, i) => (
        <View key={i}>
          {i > 0 ? <Divider inset={4} /> : null}
          {row}
        </View>
      ))}
    </View>
  );
}

export type SettingsRowProps = {
  label: string;
  /** Shown on the right, e.g. the email address. */
  value?: string;
  /** Mono value, for handles. */
  mono?: boolean;
  /** Makes the row a button with a chevron. */
  onPress?: () => void;
};

export function SettingsRow({ label, value, mono = false, onPress }: SettingsRowProps) {
  const content = (
    <>
      <Text variant="body" style={styles.label}>
        {label}
      </Text>
      {value ? (
        <Text
          variant={mono ? 'handleLg' : 'caption'}
          color="muted"
          numberOfLines={1}
          style={styles.value}
        >
          {value}
        </Text>
      ) : null}
      {onPress ? (
        <ChevronRight size={icon.size.sm} strokeWidth={icon.strokeWidth} color={icon.color} />
      ) : null}
    </>
  );
  if (!onPress) {
    return (
      <View style={styles.row} accessible accessibilityLabel={value ? `${label}: ${value}` : label}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: opacity.pressed }]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing[3] },
  card: {
    borderRadius: radii.card,
    borderWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  row: {
    minHeight: settings.rowHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
  },
  // The label fills the row, so a value and the chevron sit at the right edge.
  label: { flexGrow: 1, flexShrink: 0 },
  value: { flexShrink: 1, textAlign: 'right' },
});
