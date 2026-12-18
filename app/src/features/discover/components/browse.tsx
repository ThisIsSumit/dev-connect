import { FlashList } from '@shopify/flash-list';
import { useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { Chip, QueryState, Text } from '@/components/ui';
import { openTag } from '@/lib/navigation';
import type { FollowSuggestion, Job, TagCount } from '@/lib/types';
import { colors, opacity, spacing, touchTarget, typography } from '@/theme';

import { useCurrentUser } from '../../profile/api/profile';
import { UserRow } from '../../social/components/user-row';
import { useJobs, useSuggestedPeople, useTrendingTags } from '../api/discover';
import { ALL, type Filter, type Section } from '../filters';
import { JobCard } from './job-card';

/** On the unfiltered view, sections show this many until "See all" / "All jobs". */
const PREVIEW: Partial<Record<Section, number>> = { developers: 3, jobs: 1 };

const SECTIONS: Record<Section, { title: string; more?: string }> = {
  developers: { title: 'Developers to follow', more: 'See all' },
  tags: { title: 'Trending stacks this week' },
  jobs: { title: 'Jobs for you', more: 'All jobs' },
};

type Row =
  | { type: 'section'; key: string; section: Section; first: boolean; canExpand: boolean }
  | { type: 'developer'; key: string; suggestion: FollowSuggestion }
  | { type: 'tags'; key: string; tags: readonly TagCount[] }
  | { type: 'job'; key: string; job: Job }
  | { type: 'empty'; key: string };

type DiscoverData = {
  people: readonly FollowSuggestion[];
  tags: readonly TagCount[];
  jobs: readonly Job[];
};

function buildRows(data: DiscoverData, filter: Filter, expanded: ReadonlySet<Section>): Row[] {
  // Previews only apply to the plain "All" view; any filter shows every match.
  const previewing = filter === ALL;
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
  add('developers', data.people, (s) => ({ type: 'developer', key: s.user.id, suggestion: s }));
  add('tags', data.tags.length > 0 ? [data.tags] : [], (tags) => ({
    type: 'tags',
    key: 'tags',
    tags,
  }));
  const { job } = filter;
  add('jobs', job ? data.jobs.filter(job) : data.jobs, (j) => ({ type: 'job', key: j.id, job: j }));
  if (rows.length === 0) rows.push({ type: 'empty', key: 'empty' });
  return rows;
}

const moreSlop = (touchTarget - typography.caption.lineHeight) / 2;

export type BrowseProps = {
  filter: Filter;
  expanded: ReadonlySet<Section>;
  onToggleSection: (section: Section) => void;
};

/** Discover while nothing is searched: developers to follow, trending tags and jobs. */
export function Browse({ filter, expanded, onToggleSection }: BrowseProps) {
  const shows = (section: Section) => filter.sections.includes(section);
  const people = useSuggestedPeople(filter.filters, shows('developers'));
  const tags = useTrendingTags(filter.filters, shows('tags'));
  const jobs = useJobs();
  const skills = useCurrentUser().data?.skills ?? [];
  const [refreshing, setRefreshing] = useState(false);

  const queries = [
    ...(shows('developers') ? [people] : []),
    ...(shows('tags') ? [tags] : []),
    ...(shows('jobs') ? [jobs] : []),
  ];
  const failed = queries.filter((q) => q.status === 'error');
  // The sections arrive together, so the page doesn't jump as each one loads.
  if (queries.some((q) => q.status === 'pending')) return <QueryState status="pending" />;

  const rows = buildRows(
    { people: people.data ?? [], tags: tags.data ?? [], jobs: jobs.data ?? [] },
    filter,
    expanded,
  );
  const refresh = () => {
    setRefreshing(true);
    void Promise.all(queries.map((q) => q.refetch())).finally(() => setRefreshing(false));
  };

  return (
    <FlashList
      data={rows}
      keyExtractor={(row) => row.key}
      getItemType={(row) => row.type}
      extraData={expanded}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={styles.list}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={colors.muted}
          colors={[colors.accent]}
          progressBackgroundColor={colors.surface}
        />
      }
      ListHeaderComponent={
        failed[0] ? (
          <QueryState
            status="error"
            error={failed[0].error}
            onRetry={() => failed.forEach((q) => void q.refetch())}
          />
        ) : null
      }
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
                    onPress={() => onToggleSection(item.section)}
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
          case 'developer':
            return <UserRow user={item.suggestion.user} />;
          case 'tags':
            return (
              <View style={styles.tags}>
                {item.tags.map(({ tag }) => (
                  <Chip key={tag} variant="topic" label={`#${tag}`} onPress={() => openTag(tag)} />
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
            return failed.length > 0 ? null : (
              <Text variant="body" color="muted" align="center" style={styles.empty}>
                {filter === ALL ? 'Nothing here yet.' : `Nothing matches “${filter.label}”.`}
              </Text>
            );
        }
      }}
    />
  );
}

const styles = StyleSheet.create({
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
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
    paddingHorizontal: spacing[4],
    paddingTop: spacing[2],
  },
  job: { paddingHorizontal: spacing[4], paddingTop: spacing[2.5] },
  empty: { paddingVertical: spacing[12], paddingHorizontal: spacing[6] },
});
