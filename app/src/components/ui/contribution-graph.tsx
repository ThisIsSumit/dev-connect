import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { formatNumber } from '@/lib/format';
import {
  borderWidth,
  colors,
  contributionGraph,
  contributionShades,
  radii,
  spacing,
} from '@/theme';

import { Text } from './text';

export type ContributionLevel = 0 | 1 | 2 | 3 | 4;

export type ContributionGraphProps = {
  /** weeks × days levels, column-major (week 0 day 0…6, week 1 day 0…6, …). */
  levels: readonly ContributionLevel[];
  total: number;
  style?: StyleProp<ViewStyle>;
};

const { weeks, days, gap, radius } = contributionGraph;
/** 20 weeks reads as "the last 4 months". */
const MONTHS = Math.floor((weeks * 7) / 30.44);

/**
 * A card with "N contributions in the last 4 months", a Less → More hint, and a 20×7 grid of
 * square cells in five shades of accent that share the card's width.
 */
export function ContributionGraph({ levels, total, style }: ContributionGraphProps) {
  const caption = `${formatNumber(total)} contributions in the last ${MONTHS} months`;
  return (
    <View style={[styles.card, style]}>
      <View style={styles.header} importantForAccessibility="no-hide-descendants">
        <Text variant="small" color="muted" numberOfLines={1} style={styles.caption}>
          {caption}
        </Text>
        <Text variant="small" color="muted">
          Less → More
        </Text>
      </View>
      <View accessible accessibilityRole="image" accessibilityLabel={caption} style={styles.grid}>
        {Array.from({ length: weeks }, (_, w) => (
          <View key={w} style={styles.column}>
            {Array.from({ length: days }, (_, d) => (
              <View
                key={d}
                style={[
                  styles.cell,
                  { backgroundColor: contributionShades[levels[w * days + d] ?? 0] },
                ]}
              />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing[2],
    padding: spacing[3],
    borderWidth,
    borderColor: colors.border,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  caption: { flex: 1 },
  grid: { flexDirection: 'row', gap },
  column: { flex: 1, gap },
  cell: { aspectRatio: 1, borderRadius: radius },
});
