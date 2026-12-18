import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import type { Repo } from '@/lib/types';
import { borderWidth, colors, radii, spacing } from '@/theme';

export type ProjectCardProps = { repo: Repo };

/** A project on the profile's Projects tab: mono name, PINNED marker, two-line description. */
export function ProjectCard({ repo }: ProjectCardProps) {
  return (
    <View
      accessible
      accessibilityLabel={[repo.name, repo.pinned ? 'pinned' : null, repo.description]
        .filter(Boolean)
        .join(', ')}
      style={styles.card}
    >
      <View style={styles.titleRow}>
        <Text variant="project" numberOfLines={1} style={styles.name}>
          {repo.name}
        </Text>
        {repo.pinned ? (
          <Text variant="tiny" color="muted">
            PINNED
          </Text>
        ) : null}
      </View>
      {repo.description ? (
        <Text variant="caption" color="textSoft" numberOfLines={2}>
          {repo.description}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing[1],
    padding: spacing[3],
    borderWidth,
    borderColor: colors.border,
    borderRadius: radii.card,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  name: { flex: 1 },
});
