import type { CodeSnippet, Post, Repo } from '@/lib/types';

import { ago } from './time';
import { ada, hana, jonas, kofi, lea, mara, priya, tomas } from './users';

export const repos = {
  ferroHttp: {
    owner: 'mara',
    name: 'ferro-http',
    description: 'Async HTTP/1.1 + HTTP/2 server in under 3k lines of safe Rust.',
    language: 'Rust',
    stars: 12_400,
    license: 'Apache-2.0',

    pinned: true,
  },
  tinyqueue: {
    owner: 'hanasato',
    name: 'tinyqueue',
    description: 'A 2kb priority queue for TypeScript with zero dependencies and O(log n) ops.',
    language: 'TypeScript',
    stars: 4_821,
    license: 'MIT',

    pinned: true,
  },
  kubeSnap: {
    owner: 'tomas',
    name: 'kube-snap',
    description: 'Snapshot and diff the live state of a Kubernetes namespace.',
    language: 'Go',
    stars: 1_207,
    license: 'MIT',
  },
  mmkvQuery: {
    owner: 'alexchen',
    name: 'mmkv-query-persister',
    description: 'Persist TanStack Query caches to MMKV in React Native. Sync, tiny, typed.',
    language: 'TypeScript',
    stars: 642,
    license: 'MIT',

    pinned: true,
  },
  wasmLint: {
    owner: 'ada_b',
    name: 'wasm-lint',
    description: 'Lints WebAssembly text format for common footguns.',
    language: 'Rust',
    stars: 2_310,
    license: 'MIT',
  },
} as const satisfies Record<string, Repo>;

/** Every mock repo, for profile Projects tabs. */
export const allRepos: readonly Repo[] = Object.values(repos);

export const snippets = {
  debounce: {
    language: 'typescript',
    filename: 'debounce.ts',
    code: `// Debounce any async fn, keeping only the latest call
export function debounce<T extends unknown[]>(fn: (...args: T) => Promise<void>, ms = 300) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (...args: T) => {
    clearTimeout(timer);
    timer = setTimeout(() => void fn(...args), ms);
  };
}`,
  },
  closeAll: {
    language: 'go',
    filename: 'cleanup.go',
    code: `func closeAll(closers ...io.Closer) error {
	var errs []error
	for _, c := range closers {
		if err := c.Close(); err != nil {
			errs = append(errs, err)
		}
	}
	return errors.Join(errs...) // nil when errs is empty
}`,
  },
  borrowQuestion: {
    language: 'rust',
    filename: 'cache.rs',
    code: `fn get_or_insert(map: &mut HashMap<String, String>, k: &str) -> &String {
    if let Some(v) = map.get(k) {
        return v; // error[E0499]: cannot borrow \`*map\` as mutable more than once
    }
    map.insert(k.to_owned(), compute(k));
    map.get(k).unwrap()
}`,
  },
} as const satisfies Record<string, CodeSnippet>;

export const posts: readonly Post[] = [
  {
    id: 'p_debounce',
    author: priya,
    createdAt: ago({ m: 12 }),
    body: 'Finally found a debounce that plays nicely with async handlers. Dropping it here so I stop rewriting it every project.',
    attachment: { type: 'code', ...snippets.debounce },
    tags: ['typescript', 'snippets'],
    stats: { likes: 128, comments: 14, reposts: 9, bookmarks: 41 },
    viewer: { liked: true },
  },
  {
    id: 'q_borrow',
    kind: 'question',
    author: ada,
    createdAt: ago({ m: 48 }),
    body: 'Why does the borrow checker reject this even though the early return means the first borrow is over? Is there a clean way around it without cloning?',
    attachment: { type: 'code', ...snippets.borrowQuestion },
    tags: ['rust', 'question'],
    stats: { likes: 64, comments: 23, reposts: 2, bookmarks: 37 },
  },
  {
    id: 'p_ferro',
    author: mara,
    createdAt: ago({ h: 3 }),
    status: 'shipped',
    body: 'ferro-http 1.0 is out. HTTP/2, graceful shutdown, and still under 3k lines.',
    attachment: { type: 'repo', repo: repos.ferroHttp },
    tags: ['rust', 'opensource', 'http'],
    stats: { likes: 2_304, comments: 87, reposts: 312, bookmarks: 640 },
    viewer: { reposted: true, bookmarked: true },
  },
  {
    id: 'p_kube',
    author: tomas,
    createdAt: ago({ h: 5 }),
    body: 'Small Go trick: errors.Join made our cleanup paths so much shorter.',
    attachment: { type: 'code', ...snippets.closeAll },
    tags: ['go', 'til'],
    stats: { likes: 341, comments: 22, reposts: 40, bookmarks: 118 },
  },
  {
    id: 'q_migrations',
    kind: 'question',
    author: kofi,
    createdAt: ago({ h: 9 }),
    body: 'How are you all running Postgres migrations with zero downtime? Expand-and-contract by hand, or is there tooling you trust?',
    tags: ['postgres', 'question'],
    stats: { likes: 41, comments: 18, reposts: 3, bookmarks: 29 },
  },
  {
    id: 'p_jonas',
    author: jonas,
    createdAt: ago({ h: 26 }),
    status: 'open-to-work',
    body: 'Senior mobile engineer (React Native, Swift) looking for my next team. Remote or Berlin. Here is my desk setup for good measure.',
    attachment: {
      type: 'image',
      uri: 'https://picsum.photos/seed/devconnect-desk/800/450',
      alt: 'A desk with a laptop and an external monitor',
    },
    tags: ['hiring', 'reactnative'],
    stats: { likes: 56, comments: 12, reposts: 4, bookmarks: 3 },
  },
  {
    id: 'p_tinyqueue',
    author: hana,
    createdAt: ago({ d: 2 }),
    status: 'shipped',
    body: 'tinyqueue 2.0: now with a decrease-key op and 30% faster pops. Still 2kb.',
    attachment: { type: 'repo', repo: repos.tinyqueue },
    tags: ['typescript', 'opensource'],
    stats: { likes: 912, comments: 31, reposts: 77, bookmarks: 205 },
    viewer: { liked: true },
  },
  {
    id: 'p_lea',
    author: lea,
    createdAt: ago({ d: 9 }),
    body: 'Hot take: most "slow" apps are slow because of one unbounded list render, not the framework.',
    stats: { likes: 9, comments: 1, reposts: 0, bookmarks: 0 },
  },
];
