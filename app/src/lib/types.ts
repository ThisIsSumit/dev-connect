/**
 * Shared domain types. Shaped like API responses: ids are strings, dates are ISO 8601 strings.
 * UI components and mocks both import from here.
 */

export type ID = string;
export type ISODateString = string;

/** One page of a cursor-paginated list. `nextCursor` is null on the last page. */
export type Page<T> = {
  items: readonly T[];
  nextCursor: string | null;
};

// ── Users ────────────────────────────────────────────────────────────────────

export type User = {
  id: ID;
  /** Their Firebase uid, which chat goes by. Only on a profile you open and on chat partners. */
  uid?: string;
  name: string;
  /** Without the leading @. */
  handle: string;
  /** One-line role, e.g. "Staff engineer @ Vercel". */
  headline: string;
  bio?: string;
  location?: string;
  website?: string;
  /** Their photo. Without one, the avatar shows their initials. */
  avatarUrl?: string;
  /** The image behind their profile header. Without one, it's the dotted cover. */
  coverUrl?: string;
  online?: boolean;
  openToWork?: boolean;
  skills: readonly string[];
  stats: { followers: number; following: number; posts: number };
  /** Whether the signed-in user follows them. */
  isFollowing?: boolean;
  joinedAt: ISODateString;
};

export type FollowSuggestion = {
  user: User;
  /** Why they're suggested, e.g. "Followed by Mara and 3 others". */
  reason: string;
  mutualFollowers: number;
};

// ── Posts ────────────────────────────────────────────────────────────────────

export type Repo = {
  owner: string;
  name: string;
  description?: string;
  language?: string;
  stars: number;
  license?: string;
  /** Pinned to the top of the owner's Projects tab. */
  pinned?: boolean;
};

export type CodeSnippet = {
  /** Prism language id: `typescript`, `tsx`, `rust`, `go`, `python`, `json`, … */
  language: string;
  filename?: string;
  code: string;
};

export type PostAttachment =
  | ({ type: 'code' } & CodeSnippet)
  | { type: 'repo'; repo: Repo }
  | { type: 'image'; uri: string; alt: string; aspectRatio?: number };

export type PostStatus = 'shipped' | 'open-to-work';

export type PostStats = { likes: number; comments: number; reposts: number; bookmarks: number };

export type Post = {
  id: ID;
  author: User;
  /** Questions show in the Feed's Q&A tab. Defaults to 'post'. */
  kind?: 'post' | 'question';
  createdAt: ISODateString;
  status?: PostStatus;
  body: string;
  attachment?: PostAttachment;
  /** Without the leading #. */
  tags?: readonly string[];
  stats: PostStats;
  /** The signed-in user's state for this post. */
  viewer?: { liked?: boolean; reposted?: boolean; bookmarked?: boolean };
};

/** A reply under a post. Threads read oldest first. */
export type Comment = {
  id: ID;
  postId: ID;
  author: User;
  body: string;
  createdAt: ISODateString;
};

// ── Discover ─────────────────────────────────────────────────────────────────

/** A tag and how many posts have it. */
export type TagCount = {
  /** Lowercase, without the leading #. */
  tag: string;
  posts: number;
};

/** Discover's filter chips. */
export type DiscoverFilters = {
  /** A technology in the form tags use, e.g. `react-native`. */
  topic?: string;
  openToWork?: boolean;
  remote?: boolean;
};

// ── Jobs ─────────────────────────────────────────────────────────────────────

export type WorkMode = 'remote' | 'hybrid' | 'onsite';

export type Job = {
  id: ID;
  title: string;
  company: string;
  location: string;
  mode: WorkMode;
  /** Yearly, in `currency`. */
  salary?: { min: number; max: number; currency: string };
  tags: readonly string[];
  postedAt: ISODateString;
  /** Who shared it, when it came through someone's post. */
  postedBy?: User;
};

// ── Messages ─────────────────────────────────────────────────────────────────

export type Message = {
  id: ID;
  conversationId: ID;
  senderId: ID;
  body: string;
  code?: CodeSnippet;
  /** A shared repository, shown as a card in the bubble. */
  repo?: Repo;
  image?: { uri: string; aspectRatio?: number };
  sentAt: ISODateString;
  /** Your own messages only: still on its way, or not sent. Left out once the server has it. */
  delivery?: 'sending' | 'failed';
};

/** A message as the inbox shows it. */
export type MessagePreview = {
  id: ID;
  senderId: ID;
  type: 'text' | 'code' | 'repo' | 'image';
  /** Its text or caption; empty when there is none. */
  text: string;
};

export type Conversation = {
  id: ID;
  /** The other person (1:1 chats only for now). */
  participant: User;
  lastMessage: MessagePreview;
  unreadCount: number;
  updatedAt: ISODateString;
  /** No unread badge on the Messages tab for this one. */
  muted?: boolean;
  /** The other person is typing right now (mock data). */
  isTyping?: boolean;
  /** When they last reported typing, in ms. Only a recent one means they still are. */
  typingAt?: number;
};

// ── Notifications ────────────────────────────────────────────────────────────

type NotificationBase = {
  id: ID;
  createdAt: ISODateString;
  read: boolean;
};

export type Notification = NotificationBase &
  (
    | {
        /** One for all the likes (or reposts) of a post. */
        type: 'like' | 'repost';
        /** The latest person. */
        actor: User;
        /** How many more there are. */
        others: number;
        post: Post;
      }
    | { type: 'comment'; actor: User; post: Post; excerpt: string }
    | { type: 'mention'; actor: User; post: Post; source: 'post' | 'comment'; excerpt: string }
    | { type: 'follow'; actor: User }
    | { type: 'star'; actor: User; repo: Repo }
    /** A job matching the user's skills. */
    | { type: 'job'; job: Job }
  );

export type NotificationType = Notification['type'];
