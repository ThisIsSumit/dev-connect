import type { Notification } from '@/lib/types';

import { jobs } from './jobs';
import { posts, repos } from './posts';
import { ago } from './time';
import { ada, hana, kofi, lea, mara, priya, tomas } from './users';

// The signed-in user's own posts aren't in the feed mocks, so notifications point at feed posts.
// Look posts up by id, not position: inserting a post must not silently repoint notifications.
function postById(id: string) {
  const post = posts.find((p) => p.id === id);
  if (!post) throw new Error(`Mock post ${id} missing`);
  return post;
}
const debouncePost = postById('p_debounce');
const ferroPost = postById('p_ferro');
const kubePost = postById('p_kube');

const rustJob = jobs.find((j) => j.id === 'j_rust_platform');
if (!rustJob) throw new Error('Mock job j_rust_platform missing');

/** Most recent first. */
export const notifications: readonly Notification[] = [
  {
    id: 'n1',
    type: 'like',
    actor: mara,
    others: 47,
    post: debouncePost,
    createdAt: ago({ m: 8 }),
    read: false,
  },
  {
    id: 'n2',
    type: 'comment',
    actor: priya,
    post: debouncePost,
    excerpt: 'Nice, the void fn(...args) is the part everyone forgets.',
    createdAt: ago({ m: 25 }),
    read: false,
  },
  { id: 'n3', type: 'follow', actor: ada, createdAt: ago({ h: 1 }), read: false },
  { id: 'n3b', type: 'job', job: rustJob, createdAt: ago({ h: 2 }), read: false },
  {
    id: 'n4',
    type: 'star',
    actor: hana,
    repo: repos.kubeSnap,
    createdAt: ago({ h: 3 }),
    read: true,
  },
  {
    id: 'n5',
    type: 'repost',
    actor: tomas,
    others: 11,
    post: ferroPost,
    createdAt: ago({ h: 7 }),
    read: true,
  },
  {
    id: 'n6',
    type: 'mention',
    actor: lea,
    post: kubePost,
    source: 'comment',
    excerpt: '@alexchen you were asking about errors.Join last week',
    createdAt: ago({ d: 1 }),
    read: true,
  },
  { id: 'n7', type: 'follow', actor: kofi, createdAt: ago({ d: 2 }), read: true },
];
