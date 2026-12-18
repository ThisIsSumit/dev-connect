import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { Search } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Chip, ListRow, QueryState, Screen, Text, TextField } from '@/components/ui';
import type { FollowSuggestion, Job, TechStack } from '@/lib/types';
import { opacity, spacing, touchTarget, typography } from '@/theme';

import { useCurrentUser } from '../../profile/api/profile';
import { FollowButton } from '../../social/components/follow-button';
import { type DiscoverData, useDiscover } from '../api/discover';
import { JobCard } from '../components/job-card';

type Section = 'developers' | 'stacks' | 'jobs';

type Filter = {
  label: string;
  sections: readonly Section[];
  developer?: (s: FollowSuggestion) => boolean;
  stack?: (s: TechStack) => boolean;
  job?: (j: Job) => boolean;
};

const ALL: readonly Section[] = ['developers', 'stacks', 'jobs'];

/** "React Native" → "react-native", the form stack technologies and job tags use. */
const slug = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '-');

const topic = (name: string): Filter => {
  const t = slug(name);
  return {
    label: name,
    sections: ALL,
    developer: ({ user }) => user.skills.some((s) => slug(s) === t),
    stack: (s) => s.technologies.includes(t),
    job: (j) => j.tags.includes(t),
  };
};

const FILTERS: readonly Filter[] = [
  { label: 'All', sections: ALL },
  topic('React Native'),
  {
    label: 'Open to work',
    sections: ['developers'],
    developer: ({ user }) => Boolean(user.openToWork),
  },
  { label: 'Remote', sections: ['jobs'], job: (j) => j.mode === 'remote' },
  topic('TypeScript'),
  topic('Rust'),
  topic('Go'),
];

/** On the unfiltered view, sections show this many until "See all" / "All jobs". */
const PREVIEW: Partial<Record<Section, number>> = { developers: 3, jobs: 1 };

const SECTIONS: Record<Section, { title: string; more?: string }> = {
  developers: { title: 'Developers to follow', more: 'See all' },
  stacks: { title: 'Trending stacks this week' },
  jobs: { title: 'Jobs for you', more: 'All jobs' },
};

type Row =
  | { type: 'section'; key: string; section: Section; first: boolean; canExpand: boolean }
  | { type: 'developer'; key: string; suggestion: FollowSuggestion }
  | { type: 'topics'; key: string; topics: readonly string[] }
  | { type: 'job'; key: string; job: Job }
  | { type: 'empty'; key: string };

const includesQuery = (q: string, ...fields: readonly string[]) =>
  !q || fields.some((f) => f.toLowerCase().includes(q));

function buildRows(
  data: DiscoverData,
  filter: Filter,
  rawQuery: string,
  expanded: ReadonlySet<Section>,
): Row[] {
  const q = rawQuery.trim().toLowerCase();
  // Previews only apply to the plain "All" view; any filter or search shows every match.
  const previewing = filter.label === 'All' && !q;
  const developers = data.suggestions.filter(
    (s) =>
      (filter.developer?.(s) ?? true) &&
      includesQuery(q, s.user.name, s.user.handle, s.user.headline, ...s.user.skills),
  );
  const stacks = data.stacks.filter(
    (s) => (filter.stack?.(s) ?? true) && includesQuery(q, s.name, ...s.technologies),
  );
  const topics = [...new Set(stacks.flatMap((s) => s.technologies))];
  const matchingJobs = data.jobs.filter(
    (j) => (filter.job?.(j) ?? true) && includesQuery(q, j.title, j.company, ...j.tags),
  );

  const rows: Row[] = [];
  const add = <T,>(section: Section, items: readonly T[], toRow: (item: T) => Row) => {
    if (!filter.sections.includes(section) || items.length === 0) return;
    const limit = PREVIEW[section];
    const capped = previewing && limit !== undefined && !expanded.has(section);
    const canExpand = previewing && limit !== undefined && items.length > limit;
    rows.push({
      type: 'section',
      key: `s_${section}`,
      section,
      first: rows.length === 0,
      canExpand,
    });
    rows.push(...(capped ? items.slice(0, limit) : items).map(toRow));
  };
  add('developers', developers, (s) => ({ type: 'developer', key: s.user.id, suggestion: s }));
  if (topics.length > 0)
    add('stacks', [topics], (t) => ({ type: 'topics', key: 'topics', topics: t }));
  add('jobs', matchingJobs, (j) => ({ type: 'job', key: j.id, job: j }));
  if (rows.length === 0) rows.push({ type: 'empty', key: 'empty' });
  return rows;
}

const moreSlop = (touchTarget - typography.caption.lineHeight) / 2;

export default function DiscoverScreen() {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>(FILTERS[0] ?? { label: 'All', sections: ALL });
  const [expanded, setExpanded] = useState<ReadonlySet<Section>>(new Set());

  const discover = useDiscover();
  const skills = useCurrentUser().data?.skills ?? [];
  const rows = discover.data ? buildRows(discover.data, filter, query, expanded) : [];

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
        <TextField
          variant="search"
          icon={Search}
          placeholder="Search people, stacks, jobs"
          value={query}
          onChangeText={setQuery}
          onClear={() => setQuery('')}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          accessibilityLabel="Search"
        />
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
              selected={f.label === filter.label}
              onPress={() => setFilter(f)}
            />
          ))}
        </ScrollView>
      </View>
      {discover.status !== 'success' ? (
        <QueryState
          status={discover.status}
          error={discover.error}
          onRetry={() => void discover.refetch()}
        />
      ) : null}
      <FlashList
        data={rows}
        keyExtractor={(row) => row.key}
        getItemType={(row) => row.type}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          switch (item.type) {
            case 'section': {
              const { title, more } = SECTIONS[item.section];
              const open = expanded.has(item.section);
              return (
                <View style={[styles.section, item.first && styles.sectionFirst]}>
                  <Text variant="sectionTitle" accessibilityRole="header">
                    {title}
                  </Text>
                  {item.canExpand && more ? (
                    <Pressable
                      accessibilityRole="button"
                      hitSlop={{ top: moreSlop, bottom: moreSlop, left: spacing[2] }}
                      onPress={() => toggleSection(item.section)}
                      style={({ pressed }) => pressed && { opacity: opacity.pressed }}
                    >
                      <Text variant="caption" color="accent">
                        {open ? 'Show less' : more}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              );
            }
            case 'developer': {
              const { user } = item.suggestion;
              return (
                <ListRow
                  avatar={{ name: user.name }}
                  avatarSize={44}
                  title={user.name}
                  titleVariant="rowTitle"
                  handle={user.handle}
                  subtitle={user.skills.slice(0, 2).join(', ')}
                  subtitleLines={2}
                  onPress={() =>
                    router.push({ pathname: '/user/[handle]', params: { handle: user.handle } })
                  }
                  right={<FollowButton user={user} />}
                />
              );
            }
            case 'topics':
              return (
                <View style={styles.topics}>
                  {item.topics.map((t) => (
                    <Chip key={t} variant="topic" label={`#${t}`} onPress={() => setQuery(t)} />
                  ))}
                </View>
              );
            case 'job':
              return (
                <View style={styles.job}>
                  <JobCard job={item.job} skills={skills} />
                </View>
              );
            case 'empty':
              return (
                <Text variant="body" color="muted" align="center" style={styles.empty}>
                  Nothing matches “{query || filter.label}”.
                </Text>
              );
          }
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: {
    gap: spacing[2.5],
    paddingHorizontal: spacing[4],
    paddingTop: spacing[3.5],
  },
  chips: {
    gap: spacing[2],
    paddingHorizontal: spacing[4],
    paddingTop: spacing[3],
  },
  list: { paddingBottom: spacing[8] },
  section: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingTop: spacing[5],
    paddingBottom: spacing[0.5],
  },
  sectionFirst: { paddingTop: spacing[4] },
  topics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
    paddingHorizontal: spacing[4],
    paddingTop: spacing[2],
  },
  job: { paddingHorizontal: spacing[4], paddingTop: spacing[2.5] },
  empty: { paddingVertical: spacing[12], paddingHorizontal: spacing[6] },
});
