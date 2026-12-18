import { Book } from 'lucide-react-native';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { formatCount } from '@/lib/format';
import type { Repo } from '@/lib/types';
import { borderWidth, colors, feed, icon, languageColors, opacity, radii, spacing } from '@/theme';

import { Text } from './text';

export type RepoCardProps = {
  repo: Repo;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
};

/** owner/name, a two-line description, then language · ★ stars · licence. */
export function RepoCard({ repo, onPress, style }: RepoCardProps) {
  const { owner, name, description, language, stars, license } = repo;
  const slug = `${owner}/${name}`;

  return (
    <Pressable
      accessibilityRole={onPress ? 'link' : undefined}
      accessibilityLabel={[
        `Repository ${slug}`,
        description,
        language,
        `${stars} stars`,
        license && `${license} licence`,
      ]
        .filter(Boolean)
        .join(', ')}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.root, pressed && { opacity: opacity.pressed }, style]}
    >
      <View style={styles.titleRow}>
        <Book size={icon.size.xs} strokeWidth={icon.strokeWidth} color={icon.color} />
        <Text variant="repo" numberOfLines={1} style={styles.shrink}>
          {slug}
        </Text>
      </View>

      {description ? (
        <Text variant="caption" color="textSoft" numberOfLines={2}>
          {description}
        </Text>
      ) : null}

      <View style={styles.metaRow}>
        {language ? (
          <View style={styles.meta}>
            <View
              style={[styles.dot, { backgroundColor: languageColors[language] ?? colors.muted }]}
            />
            <Text variant="small" color="muted">
              {language}
            </Text>
          </View>
        ) : null}
        <Text variant="small" color="muted">
          ★ {formatCount(stars)}
        </Text>
        {license ? (
          <Text variant="small" color="muted">
            {license}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing[2],
    padding: spacing[3],
    borderWidth,
    borderColor: colors.border,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2.5],
  },
  shrink: { flexShrink: 1 },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1.5],
  },
  dot: {
    width: feed.languageDot,
    height: feed.languageDot,
    borderRadius: radii.full,
  },
});
