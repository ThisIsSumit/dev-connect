import type { User } from '@/lib/types';

import { ago } from './time';

/** The signed-in user. */
export const currentUser: User = {
  id: 'u_me',
  name: 'Alex Chen',
  handle: 'alexchen',
  headline: 'Mobile engineer · React Native & Swift',
  bio: 'Building DevConnect. Previously shipped apps for fintech and health. Coffee, keyboards, typed everything.',
  location: 'Toronto',
  website: 'alexchen.dev',
  online: true,
  skills: ['TypeScript', 'React Native', 'Swift', 'GraphQL'],
  stats: { followers: 1284, following: 312, posts: 87 },
  joinedAt: ago({ d: 412 }),
};

export const priya: User = {
  id: 'u_priya',
  name: 'Priya Raman',
  handle: 'priya.codes',
  headline: 'Staff engineer · Frontend platform',
  bio: 'Design systems, build tooling and debounce functions.',
  location: 'Bengaluru',
  online: true,
  skills: ['TypeScript', 'React', 'Vite'],
  stats: { followers: 18_420, following: 640, posts: 932 },
  isFollowing: true,
  joinedAt: ago({ d: 900 }),
};

export const mara: User = {
  id: 'u_mara',
  name: 'Mara Okafor',
  handle: 'mara',
  headline: 'Systems engineer · Maintainer of ferro-http',
  bio: 'Rust, networking, and making servers boring.',
  location: 'Lagos',
  skills: ['Rust', 'Linux', 'HTTP/2'],
  stats: { followers: 9_310, following: 201, posts: 410 },
  isFollowing: true,
  joinedAt: ago({ d: 760 }),
};

export const jonas: User = {
  id: 'u_jonas',
  name: 'Jonas Weber',
  handle: 'jweber',
  headline: 'Senior mobile engineer',
  bio: 'React Native since 0.18. Looking for my next team.',
  location: 'Berlin',
  openToWork: true,
  skills: ['React Native', 'Swift', 'Kotlin'],
  stats: { followers: 2_115, following: 388, posts: 156 },
  joinedAt: ago({ d: 530 }),
};

export const lea: User = {
  id: 'u_lea',
  name: 'Lea Kim',
  handle: 'leakim',
  headline: 'Performance engineer',
  location: 'Seoul',
  skills: ['Profiling', 'C++', 'React Native'],
  stats: { followers: 4_870, following: 150, posts: 233 },
  isFollowing: true,
  joinedAt: ago({ d: 610 }),
};

export const tomas: User = {
  id: 'u_tomas',
  name: 'Tomás Silva',
  handle: 'tomas',
  headline: 'Platform engineer · Go & Kubernetes',
  location: 'Lisbon',
  skills: ['Go', 'Kubernetes', 'Terraform'],
  stats: { followers: 3_402, following: 290, posts: 198 },
  joinedAt: ago({ d: 300 }),
};

export const hana: User = {
  id: 'u_hana',
  name: 'Hana Sato',
  handle: 'hanasato',
  headline: 'Design engineer',
  bio: 'Pixels and the code that pushes them. Author of tinyqueue.',
  location: 'Tokyo',
  online: true,
  skills: ['TypeScript', 'Figma', 'Animation'],
  stats: { followers: 6_045, following: 512, posts: 344 },
  joinedAt: ago({ d: 480 }),
};

export const ada: User = {
  id: 'u_ada',
  name: 'Ada Brennan',
  handle: 'ada_b',
  headline: 'Compiler engineer',
  location: 'Dublin',
  online: true,
  skills: ['Rust', 'LLVM', 'WebAssembly'],
  stats: { followers: 7_788, following: 96, posts: 121 },
  joinedAt: ago({ d: 700 }),
};

export const kofi: User = {
  id: 'u_kofi',
  name: 'Kofi Mensah',
  handle: 'kofi.dev',
  headline: 'Backend engineer · Postgres enjoyer',
  location: 'Accra',
  skills: ['PostgreSQL', 'Elixir', 'Go'],
  stats: { followers: 1_930, following: 402, posts: 88 },
  joinedAt: ago({ d: 220 }),
};

export const users: readonly User[] = [
  currentUser,
  priya,
  mara,
  jonas,
  lea,
  tomas,
  hana,
  ada,
  kofi,
];
