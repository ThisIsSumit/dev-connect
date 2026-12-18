import type { Job } from '@/lib/types';

import { ago } from './time';
import { lea, mara } from './users';

export const jobs: readonly Job[] = [
  {
    id: 'j_rn_senior',
    title: 'Senior React Native Engineer',
    company: 'Northwind Labs',
    location: 'Remote · EU',
    mode: 'remote',
    salary: { min: 95_000, max: 125_000, currency: 'EUR' },
    tags: ['react-native', 'typescript', 'expo'],
    postedAt: ago({ h: 6 }),
  },
  {
    id: 'j_rust_platform',
    title: 'Rust Platform Engineer',
    company: 'Stackyard',
    location: 'Lagos or remote',
    mode: 'hybrid',
    salary: { min: 80_000, max: 110_000, currency: 'USD' },
    tags: ['rust', 'networking', 'linux'],
    postedAt: ago({ d: 1 }),
    postedBy: mara,
  },
  {
    id: 'j_perf',
    title: 'Mobile Performance Engineer',
    company: 'Lumen Health',
    location: 'Seoul',
    mode: 'onsite',
    tags: ['profiling', 'react-native', 'c++'],
    postedAt: ago({ d: 3 }),
    postedBy: lea,
  },
  {
    id: 'j_design_eng',
    title: 'Design Engineer',
    company: 'Parcel & Co',
    location: 'Remote · Americas',
    mode: 'remote',
    salary: { min: 120_000, max: 150_000, currency: 'USD' },
    tags: ['typescript', 'animation', 'design-systems'],
    postedAt: ago({ d: 5 }),
  },
];
