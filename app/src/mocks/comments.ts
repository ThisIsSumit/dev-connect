import type { Comment, User } from '@/lib/types';

import { ago } from './time';
import { ada, hana, jonas, kofi, lea, mara, priya, tomas } from './users';

type Seed = { author: User; body: string; m?: number; h?: number; d?: number };

const seeds: Readonly<Record<string, readonly Seed[]>> = {
  p_debounce: [
    { author: mara, body: 'Nice. Does it cancel the pending call on unmount?', m: 50 },
    { author: priya, body: 'Yes, the cleanup clears the timer. Added a test for it too.', m: 42 },
    { author: jonas, body: 'Stealing this for our search box.', m: 20 },
  ],
  q_borrow: [
    {
      author: tomas,
      body: 'The closure borrows `self` mutably for as long as it lives. Clone the field you need first, then move the clone in.',
      h: 2,
    },
    { author: ada, body: 'That was it, thanks. Compiles now.', h: 1 },
    { author: kofi, body: '`std::mem::take` works too if you can leave a default behind.', m: 30 },
  ],
  p_ferro: [
    { author: hana, body: 'Congrats on shipping! The HTTP/2 numbers look great.', h: 5 },
    { author: lea, body: 'Under 3k lines is wild. Reading the source tonight.', h: 4 },
    { author: kofi, body: 'Any plans for HTTP/3?', h: 3 },
    { author: mara, body: 'Eventually. QUIC first needs a lot more than 3k lines.', h: 2 },
  ],
  p_kube: [
    { author: priya, body: 'Does it handle CRDs?', h: 9 },
    { author: tomas, body: 'Yes, anything the API server lists.', h: 8 },
  ],
  q_migrations: [
    {
      author: jonas,
      body: 'Expand, migrate, contract: add the new column, backfill, switch reads, then drop the old one in a later deploy.',
      h: 20,
    },
  ],
  p_tinyqueue: [{ author: ada, body: 'Using it in a scheduler. Zero issues so far.', d: 1 }],
};

/** A mock post's comments, oldest first. Posts without any return []. */
export function commentsForPost(postId: string): Comment[] {
  return (seeds[postId] ?? []).map((seed, i) => ({
    id: `${postId}_c${i + 1}`,
    postId,
    author: seed.author,
    body: seed.body,
    createdAt: ago({ m: seed.m, h: seed.h, d: seed.d }),
  }));
}
