import { FlashList } from '@shopify/flash-list';
import { Clock, X } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { IconButton, Text } from '@/components/ui';
import { icon, opacity, spacing, touchTarget, typography } from '@/theme';

export type RecentSearchesProps = {
  searches: readonly string[];
  onSelect: (query: string) => void;
  onRemove: (query: string) => void;
  onClear: () => void;
};

/** Shown under the search field before anything is typed. */
export function RecentSearches({ searches, onSelect, onRemove, onClear }: RecentSearchesProps) {
  return (
    <FlashList
      data={searches}
      keyExtractor={(query) => query}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      ListHeaderComponent={
        searches.length > 0 ? (
          <View style={styles.header}>
            <Text variant="sectionTitle" accessibilityRole="header">
              Recent searches
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear all recent searches"
              hitSlop={{ top: clearSlop, bottom: clearSlop, left: spacing[2] }}
              onPress={onClear}
              style={({ pressed }) => pressed && { opacity: opacity.pressed }}
            >
              <Text variant="caption" color="accent">
                Clear all
              </Text>
            </Pressable>
          </View>
        ) : null
      }
      ListEmptyComponent={
        <Text variant="body" color="muted" align="center" style={styles.empty}>
          Search for people, posts and tags. Your recent searches show up here.
        </Text>
      }
      renderItem={({ item }) => (
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Search for ${item}`}
            onPress={() => onSelect(item)}
            style={({ pressed }) => [styles.query, pressed && { opacity: opacity.pressed }]}
          >
            <Clock size={icon.size.sm} strokeWidth={icon.strokeWidth} color={icon.color} />
            <Text variant="body" numberOfLines={1} style={styles.text}>
              {item}
            </Text>
          </Pressable>
          <IconButton
            icon={X}
            iconSize="sm"
            accessibilityLabel={`Remove ${item} from recent searches`}
            onPress={() => onRemove(item)}
          />
        </View>
      )}
    />
  );
}

const clearSlop = (touchTarget - typography.caption.lineHeight) / 2;

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingTop: spacing[4],
    paddingBottom: spacing[0.5],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing[4],
    // Puts the X's edge on the 16px page margin.
    paddingRight: spacing[4] - (touchTarget - icon.size.sm) / 2,
  },
  query: {
    flex: 1,
    minWidth: 0,
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
  },
  text: { flex: 1 },
  empty: { paddingVertical: spacing[12], paddingHorizontal: spacing[6] },
});
