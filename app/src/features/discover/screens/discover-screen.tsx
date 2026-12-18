import { useFocusEffect } from 'expo-router';
import { Search } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { BackHandler, Keyboard, ScrollView, StyleSheet, View } from 'react-native';

import { Button, Chip, Screen, Text, TextField } from '@/components/ui';
import { useAuthUser } from '@/lib/stores/auth';
import { GUEST_PROFILE_KEY } from '@/lib/stores/local-profiles';
import { useRecentSearches } from '@/lib/stores/recent-searches';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { buttonSizes, spacing } from '@/theme';

import { Browse } from '../components/browse';
import { RecentSearches } from '../components/recent-searches';
import { SearchResults } from '../components/search-results';
import { ALL, type Filter, FILTERS, type Section } from '../filters';

/** Search after this long a pause in typing. */
const SEARCH_DEBOUNCE_MS = 300;
/** The longest search the API accepts. */
const MAX_QUERY_LENGTH = 100;
const NO_SEARCHES: readonly string[] = [];

export default function DiscoverScreen() {
  const [text, setText] = useState('');
  /** From tapping the search field until Cancel: recent searches, then results. */
  const [searching, setSearching] = useState(false);
  const [filter, setFilter] = useState<Filter>(ALL);
  const [expanded, setExpanded] = useState<ReadonlySet<Section>>(new Set());

  const typed = text.trim();
  const debounced = useDebouncedValue(typed, SEARCH_DEBOUNCE_MS);
  const account = useAuthUser()?.uid ?? GUEST_PROFILE_KEY;
  const recent = useRecentSearches((s) => s.byAccount[account]) ?? NO_SEARCHES;
  const addRecent = useRecentSearches((s) => s.add);
  const removeRecent = useRecentSearches((s) => s.remove);
  const clearRecent = useRecentSearches((s) => s.clear);

  const stopSearching = useCallback(() => {
    setText('');
    setSearching(false);
    Keyboard.dismiss();
  }, []);

  // Android's back button leaves the search first, but only while this screen is the one on show.
  useFocusEffect(
    useCallback(() => {
      if (!searching) return;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        stopSearching();
        return true;
      });
      return () => subscription.remove();
    }, [searching, stopSearching]),
  );

  const toggleSection = (section: Section) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(section)) next.delete(section);
      else next.add(section);
      return next;
    });

  return (
    <Screen edges={['top', 'left', 'right']}>
      <View style={styles.top}>
        <Text variant="screenTitle" accessibilityRole="header">
          Discover
        </Text>
        <View style={styles.searchRow}>
          <TextField
            variant="search"
            icon={Search}
            placeholder="Search people, stacks, jobs"
            value={text}
            onChangeText={setText}
            onFocus={() => setSearching(true)}
            onSubmitEditing={() => addRecent(account, typed)}
            onClear={() => setText('')}
            returnKeyType="search"
            maxLength={MAX_QUERY_LENGTH}
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel="Search"
            containerStyle={styles.searchField}
          />
          {searching ? (
            <Button
              label="Cancel"
              variant="ghost"
              size="sm"
              onPress={stopSearching}
              style={styles.cancel}
            />
          ) : null}
        </View>
      </View>
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          keyboardShouldPersistTaps="handled"
        >
          {FILTERS.map((f) => (
            <Chip
              key={f.label}
              variant="filter"
              label={f.label}
              selected={f === filter}
              onPress={() => setFilter(f)}
            />
          ))}
        </ScrollView>
      </View>
      {!searching ? (
        <Browse filter={filter} expanded={expanded} onToggleSection={toggleSection} />
      ) : typed ? (
        <SearchResults
          q={debounced}
          filters={filter.filters}
          filterLabel={filter === ALL ? undefined : filter.label}
          onOpen={() => addRecent(account, typed)}
        />
      ) : (
        <RecentSearches
          searches={recent}
          onSelect={(query) => {
            setText(query);
            addRecent(account, query);
          }}
          onRemove={(query) => removeRecent(account, query)}
          onClear={() => clearRecent(account)}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: {
    gap: spacing[2.5],
    paddingHorizontal: spacing[4],
    paddingTop: spacing[3.5],
  },
  searchRow: { flexDirection: 'row', alignItems: 'center' },
  searchField: { flex: 1 },
  // The label's own padding is the gap to the field, and its end sits on the page margin.
  cancel: { alignSelf: 'center', marginRight: -buttonSizes.sm.paddingHorizontal },
  chips: {
    gap: spacing[2],
    paddingHorizontal: spacing[4],
    paddingTop: spacing[3],
  },
});
