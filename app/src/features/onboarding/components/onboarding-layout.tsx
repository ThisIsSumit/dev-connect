import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton, Screen, Text } from '@/components/ui';
import { borderWidth, colors, header, icon, onboarding, spacing, touchTarget } from '@/theme';

import { StepDots } from './step-dots';

// Puts the back icon's edge on the 16px page margin, as HeaderBar does.
const EDGE = spacing[4] - (touchTarget - icon.size.lg) / 2;

export type OnboardingLayoutProps = {
  step: number;
  stepCount: number;
  /** Shows a back button on the left. */
  onBack?: () => void;
  /** Top-right, e.g. Sign out. */
  right?: ReactNode;
  /** The step's own scroll view, filling the space between the dots and the footer. */
  children: ReactNode;
  /** Pinned to the bottom, above the keyboard when it's open: the Continue button. */
  footer: ReactNode;
};

/** Step dots centred at the top, the step in the middle, Continue pinned to the bottom. */
export function OnboardingLayout({
  step,
  stepCount,
  onBack,
  right,
  children,
  footer,
}: OnboardingLayoutProps) {
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.side}>
          {onBack ? (
            <IconButton
              icon={ChevronLeft}
              iconSize="lg"
              accessibilityLabel="Back"
              onPress={onBack}
            />
          ) : null}
        </View>
        <StepDots count={stepCount} current={step} />
        <View style={[styles.side, styles.right]}>{right}</View>
      </View>
      <View style={styles.body}>{children}</View>
      {/* Screen already pads the bottom inset, so ride the keyboard that much lower. */}
      <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom }}>
        <View style={styles.footer}>{footer}</View>
      </KeyboardStickyView>
    </Screen>
  );
}

/** Title and the muted line under it, at the top of each step. */
export function StepHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <View style={styles.heading}>
      <Text variant="screenTitle" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="bodySm" color="muted">
        {subtitle}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: header.height,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: EDGE,
  },
  side: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  right: { justifyContent: 'flex-end', paddingRight: spacing[4] - EDGE },
  body: { flex: 1 },
  footer: {
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingTop: onboarding.footerPaddingTop,
    paddingBottom: onboarding.footerPaddingBottom,
    borderTopWidth: borderWidth,
    borderTopColor: colors.divider,
    backgroundColor: colors.bg,
  },
  heading: { gap: spacing[1.5] },
});
