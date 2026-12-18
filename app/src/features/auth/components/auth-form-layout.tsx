import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { HeaderBar, Screen, Text } from '@/components/ui';
import { spacing } from '@/theme';

export type AuthFormLayoutProps = {
  title: string;
  subtitle: string;
  children: ReactNode;
  /** Pinned under the form, e.g. "New to DevConnect? Create an account". */
  footer?: ReactNode;
};

/**
 * Email sign-in, sign-up and forgot password: back button, a 26pt title with a muted line under
 * it, then the form. Scrolls so the focused field stays above the keyboard.
 */
export function AuthFormLayout({ title, subtitle, children, footer }: AuthFormLayoutProps) {
  return (
    <Screen>
      <HeaderBar />
      <KeyboardAwareScrollView
        bottomOffset={spacing[6]}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <View style={styles.heading}>
          <Text variant="screenTitle" accessibilityRole="header">
            {title}
          </Text>
          <Text variant="bodySm" color="muted">
            {subtitle}
          </Text>
        </View>
        <View style={styles.form}>{children}</View>
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAwareScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing[4],
    paddingTop: spacing[2],
    paddingBottom: spacing[6],
  },
  heading: { gap: spacing[1.5] },
  form: { gap: spacing[4], marginTop: spacing[6] },
  footer: { marginTop: 'auto', paddingTop: spacing[8], alignItems: 'center' },
});
