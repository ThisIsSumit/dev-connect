import { StyleSheet, View } from 'react-native';

import { colors, onboarding, radii } from '@/theme';

/** One dot per step; steps reached so far are accent, the current one stretched into a pill. */
export function StepDots({ count, current }: { count: number; current: number }) {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Step ${current + 1} of ${count}`}
      accessibilityValue={{ min: 1, max: count, now: current + 1 }}
      style={styles.row}
    >
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={[
            styles.dot,
            i === current && styles.current,
            { backgroundColor: i <= current ? colors.accent : colors.border },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: onboarding.dotGap },
  dot: { width: onboarding.dotSize, height: onboarding.dotSize, borderRadius: radii.full },
  current: { width: onboarding.activeDotWidth },
});
