import { CircleAlert } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { colors, icon, spacing, typography } from '@/theme';

/** A form-level error (wrong password, network) above the submit button. Announced when shown. */
export function FormError({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <View style={styles.root} accessibilityLiveRegion="polite" role="alert">
      <View style={styles.icon}>
        <CircleAlert size={icon.size.xsm} strokeWidth={icon.strokeWidth} color={colors.danger} />
      </View>
      <Text variant="caption" color="danger" style={styles.text}>
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[2] },
  // Centres the icon on the first line of text.
  icon: { marginTop: (typography.caption.lineHeight - icon.size.xsm) / 2 },
  text: { flex: 1 },
});
