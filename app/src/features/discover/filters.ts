import type { DiscoverFilters, Job } from '@/lib/types';

export type Section = 'developers' | 'tags' | 'jobs';

/** A filter chip: what it asks the API for, and which sections it leaves while browsing. */
export type Filter = {
  label: string;
  sections: readonly Section[];
  filters: DiscoverFilters;
  job?: (job: Job) => boolean;
};

const ALL_SECTIONS: readonly Section[] = ['developers', 'tags', 'jobs'];

export const ALL: Filter = { label: 'All', sections: ALL_SECTIONS, filters: {} };

/** `tag` is the form tags use: "React Native" → "react-native". */
const topic = (label: string, tag: string): Filter => ({
  label,
  sections: ALL_SECTIONS,
  filters: { topic: tag },
  job: (job) => job.tags.includes(tag),
});

export const FILTERS: readonly Filter[] = [
  ALL,
  topic('React Native', 'react-native'),
  { label: 'Open to work', sections: ['developers'], filters: { openToWork: true } },
  {
    label: 'Remote',
    sections: ['developers', 'jobs'],
    filters: { remote: true },
    job: (job) => job.mode === 'remote',
  },
  topic('TypeScript', 'typescript'),
  topic('Rust', 'rust'),
  topic('Go', 'go'),
];
