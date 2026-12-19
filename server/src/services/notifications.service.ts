import { createHash } from 'node:crypto';

import { and, eq, inArray, isNull, lt, ne, type SQL, sql } from 'drizzle-orm';

import { db } from '../db/client.js';
import { qualified } from '../db/qualified.js';
import {
  comments,
  follows,
  type JobRow,
  jobs,
  likes,
  type NewNotificationRow,
  notifications,
  posts,
  reposts,
  users,
} from '../db/schema/index.js';
import { enqueuePush, type NotificationEvent } from '../jobs/queues.js';
import { mentionedHandles } from '../lib/mentions.js';
import { decodePostCursor, encodePostCursor, exactTimestamp } from '../lib/post-cursor.js';
import { isForeignKeyViolation } from '../lib/postgres-error.js';
import { pushContent } from '../lib/push-content.js';
import { redis } from '../lib/redis.js';
import { loadPostsByIds, type Page, type PublicPost } from './posts.service.js';
import { sendPush } from './push.service.js';
import { getNotificationSettings, type NotificationKind } from './settings.service.js';
import { getUsersByIds, type PublicUser } from './users.service.js';

type NotificationType = NewNotificationRow['type'];

/** The setting that turns each type on or off. */
const SETTING: Record<NotificationType, NotificationKind> = {
  follow: 'follows',
  like: 'likes',
  repost: 'reposts',
  comment: 'comments',
  mention: 'mentions',
  job: 'jobs',
};

/** One per post, however many people did it: "Kabir Singh and 47 others liked your post". */
const isGrouped = (type: NotificationType): type is 'like' | 'repost' =>
  type === 'like' || type === 'repost';

// ── Creating them ────────────────────────────────────────────────────────────

/** A notification to save, if its owner wants that type. */
interface Draft {
  type: Exclude<NotificationType, 'job'>;
  userId: string;
  actorId: string;
  postId?: string;
  commentId?: string;
  createdAt: Date;
}

/** People a text mentions, by profile id. */
async function mentionedUserIds(text: string): Promise<string[]> {
  const handles = mentionedHandles(text);
  if (handles.length === 0) return [];
  const rows = await db.select({ id: users.id }).from(users).where(inArray(users.handle, handles));
  return rows.map((row) => row.id);
}

/**
 * What to tell whom, most important first: each person gets the first one they haven't turned off.
 * Empty if it was undone or deleted before the job ran.
 */
async function draftsFor(event: NotificationEvent): Promise<Draft[]> {
  switch (event.type) {
    case 'follow': {
      const rows = await db
        .select({
          userId: follows.followeeId,
          actorId: follows.followerId,
          createdAt: follows.createdAt,
        })
        .from(follows)
        .where(and(eq(follows.followerId, event.actorId), eq(follows.followeeId, event.userId)));
      return rows.map((row) => ({ type: 'follow', ...row }));
    }
    case 'like':
    case 'repost': {
      const table = event.type === 'like' ? likes : reposts;
      const rows = await db
        .select({
          userId: posts.authorId,
          actorId: table.userId,
          postId: table.postId,
          createdAt: table.createdAt,
        })
        .from(table)
        .innerJoin(posts, eq(posts.id, table.postId))
        .where(and(eq(table.userId, event.actorId), eq(table.postId, event.postId)));
      return rows.map((row) => ({ type: event.type, ...row }));
    }
    case 'comment': {
      const [row] = await db
        .select({
          postAuthorId: posts.authorId,
          actorId: comments.authorId,
          postId: comments.postId,
          commentId: comments.id,
          createdAt: comments.createdAt,
          body: comments.body,
        })
        .from(comments)
        .innerJoin(posts, eq(posts.id, comments.postId))
        .where(eq(comments.id, event.commentId));
      if (!row) return [];
      const { postAuthorId, body, ...about } = row;
      return [
        ...(await mentionedUserIds(body)).map(
          (userId) => ({ type: 'mention', userId, ...about }) as const,
        ),
        { type: 'comment', userId: postAuthorId, ...about },
      ];
    }
    case 'post': {
      const [row] = await db
        .select({ actorId: posts.authorId, createdAt: posts.createdAt, body: posts.body })
        .from(posts)
        .where(eq(posts.id, event.postId));
      if (!row) return [];
      const { body, ...about } = row;
      return (await mentionedUserIds(body)).map((userId) => ({
        type: 'mention',
        userId,
        postId: event.postId,
        ...about,
      }));
    }
  }
}

/**
 * The same id for the same event every time, so running a job twice can't notify twice. Neither
 * can unfollowing and following again.
 */
export function notificationId({
  type,
  userId,
  actorId,
  postId,
  commentId,
}: Omit<Draft, 'createdAt'>): string {
  const about = isGrouped(type)
    ? [postId]
    : type === 'comment'
      ? [commentId]
      : type === 'mention'
        ? [commentId ?? postId, userId]
        : [actorId, userId];
  const hex = createHash('sha256')
    .update([type, ...about].join(':'))
    .digest('hex');
  // Version 8 is for custom uuids: https://www.rfc-editor.org/rfc/rfc9562#name-uuid-version-8
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Saves it and returns its id if it's to be pushed. */
async function save(draft: Draft): Promise<string | undefined> {
  const row = { id: notificationId(draft), ...draft };
  if (!isGrouped(draft.type)) {
    await db.insert(notifications).values(row).onConflictDoNothing();
    return row.id;
  }
  // Another like: the post's notification is news again. Not when the same person takes their like
  // back and likes it again, or when an older one is only handled now.
  await db
    .insert(notifications)
    .values(row)
    .onConflictDoUpdate({
      target: [notifications.postId, notifications.type],
      targetWhere: sql`${notifications.type} in ('like', 'repost')`,
      set: { actorId: draft.actorId, createdAt: draft.createdAt, readAt: null },
      setWhere: and(
        lt(notifications.createdAt, draft.createdAt),
        ne(notifications.actorId, draft.actorId),
      ),
    });
  const [saved] = await db
    .select({ id: notifications.id, createdAt: notifications.createdAt })
    .from(notifications)
    .where(and(eq(notifications.postId, draft.postId ?? ''), eq(notifications.type, draft.type)));
  return saved?.createdAt.getTime() === draft.createdAt.getTime() ? saved.id : undefined;
}

/** Likes that come together make one push. */
const GROUP_DELAY_MS = 10_000;
/** A popular post buzzes its author at most this often. */
const GROUP_QUIET_MS = 10 * 60 * 1000;

const lastPushKey = (id: string) => `push:last:${id}`;

async function queuePush(id: string, grouped: boolean): Promise<void> {
  let options = {};
  if (grouped) {
    const last = Number(await redis.get(lastPushKey(id)));
    options = {
      delay: Math.max(GROUP_DELAY_MS, last + GROUP_QUIET_MS - Date.now()),
      key: String(last),
    };
  }
  if (!(await enqueuePush(id, options))) throw new Error('Could not queue the push');
}

/** Saves a notification for everyone the event is news to, and queues their pushes. */
export async function createNotifications(event: NotificationEvent): Promise<void> {
  const told = new Set<string>();
  for (const draft of await draftsFor(event)) {
    // What you do yourself isn't news to you.
    if (draft.userId === draft.actorId || told.has(draft.userId)) continue;
    const settings = await getNotificationSettings(draft.userId);
    if (!settings[SETTING[draft.type]]) continue;
    told.add(draft.userId);
    try {
      const id = await save(draft);
      if (id) await queuePush(id, isGrouped(draft.type));
    } catch (err) {
      // The post, comment or account was deleted in the meantime.
      if (!isForeignKeyViolation(err)) throw err;
    }
  }
}

// ── Reading them ─────────────────────────────────────────────────────────────

export const NOTIFICATIONS_PAGE_SIZE = 20;

/** The app's `Job` (app/src/lib/types.ts). */
export interface PublicJob {
  id: string;
  title: string;
  company: string;
  location: string;
  mode: JobRow['mode'];
  salary?: { min: number; max: number; currency: string };
  tags: string[];
  postedAt: string;
}

/** The app's `Notification`, minus `star`, which has no data here. */
export type PublicNotification = {
  id: string;
  createdAt: string;
  read: boolean;
} & (
  | { type: 'like' | 'repost'; actor: PublicUser; others: number; post: PublicPost }
  | { type: 'comment'; actor: PublicUser; post: PublicPost; excerpt: string }
  | {
      type: 'mention';
      actor: PublicUser;
      post: PublicPost;
      source: 'post' | 'comment';
      excerpt: string;
    }
  | { type: 'follow'; actor: PublicUser }
  | { type: 'job'; job: PublicJob }
);

/** A page, and how many are unread in all. */
export interface NotificationsPage extends Page<PublicNotification> {
  unreadCount: number;
}

function toPublicJob(row: JobRow): PublicJob {
  const { salaryMin: min, salaryMax: max, salaryCurrency: currency } = row;
  return {
    id: row.id,
    title: row.title,
    company: row.company,
    location: row.location,
    mode: row.mode,
    ...(min !== null && max !== null && currency !== null
      ? { salary: { min, max, currency } }
      : {}),
    tags: row.tags,
    postedAt: row.createdAt.toISOString(),
  };
}

const column = (name: string) => qualified(notifications, name);

/** Everyone else who likes (or reposted) the notification's post now. */
const doersOf = (table: typeof likes | typeof reposts) =>
  sql`from ${table} where ${qualified(table, 'post_id')} = ${column('post_id')} and ${qualified(table, 'user_id')} <> ${column('user_id')}`;

const forGroup = (pick: (table: typeof likes | typeof reposts) => SQL, otherwise: SQL) =>
  sql`case ${column('type')} when 'like' then ${pick(likes)} when 'repost' then ${pick(reposts)} else ${otherwise} end`;

/** Who to name: for likes the latest person who still likes it. */
const actorId = forGroup(
  (table) =>
    sql`(select ${qualified(table, 'user_id')} ${doersOf(table)} order by ${qualified(table, 'created_at')} desc, ${qualified(table, 'user_id')} desc limit 1)`,
  column('actor_id'),
) as SQL<string | null>;
const doers = forGroup(
  (table) => sql`(select count(*)::int ${doersOf(table)})`,
  sql`1`,
) as SQL<number>;
/** False once everyone took their like back. */
const stillTrue = forGroup((table) => sql`exists (select 1 ${doersOf(table)})`, sql`true`);

/** The notifications that match, newest first, as `userId` sees them. */
async function loadNotifications(userId: string, where: SQL | undefined, limit: number) {
  const rows = await db
    .select({
      notification: notifications,
      at: exactTimestamp(notifications.createdAt),
      actorId,
      doers,
      comment: comments.body,
      job: jobs,
    })
    .from(notifications)
    .leftJoin(comments, eq(comments.id, notifications.commentId))
    .leftJoin(jobs, eq(jobs.id, notifications.jobId))
    .where(and(eq(notifications.userId, userId), stillTrue, where))
    .orderBy(sql`${notifications.createdAt} desc`, sql`${notifications.id} desc`)
    .limit(limit);

  const [actors, postList] = await Promise.all([
    getUsersByIds([...new Set(rows.flatMap((r) => r.actorId ?? []))], userId),
    loadPostsByIds([...new Set(rows.flatMap((r) => r.notification.postId ?? []))], userId),
  ]);
  const postById = new Map(postList.map((p) => [p.id, p]));

  return rows.map((r) => {
    const n = r.notification;
    const base = { id: n.id, createdAt: n.createdAt.toISOString(), read: n.readAt !== null };
    const actor = r.actorId ? actors.get(r.actorId) : undefined;
    const post = n.postId ? postById.get(n.postId) : undefined;
    // Undefined: something it's about was deleted a moment ago.
    const item = ((): PublicNotification | undefined => {
      if (n.type === 'job') {
        return r.job ? { ...base, type: n.type, job: toPublicJob(r.job) } : undefined;
      }
      if (!actor) return undefined;
      if (n.type === 'follow') return { ...base, type: n.type, actor };
      if (!post) return undefined;
      if (isGrouped(n.type)) return { ...base, type: n.type, actor, others: r.doers - 1, post };
      const excerpt = r.comment ?? post.body;
      return n.type === 'comment'
        ? { ...base, type: n.type, actor, post, excerpt }
        : { ...base, type: n.type, actor, post, source: n.commentId ? 'comment' : 'post', excerpt };
    })();
    return { key: { at: r.at, id: n.id }, item };
  });
}

/** The types the app's filter chips ask for. */
export const NOTIFICATION_FILTERS = ['mention', 'job'] as const;
export type NotificationFilter = (typeof NOTIFICATION_FILTERS)[number];

/** A user's notifications, newest first. */
export async function listNotifications(
  userId: string,
  options: { type?: NotificationFilter; cursor?: string } = {},
): Promise<NotificationsPage> {
  const after = options.cursor ? decodePostCursor(options.cursor) : null;
  const [rows, [unread]] = await Promise.all([
    loadNotifications(
      userId,
      and(
        options.type ? eq(notifications.type, options.type) : undefined,
        after
          ? sql`(${notifications.createdAt}, ${notifications.id}) < (${after.at}::timestamptz, ${after.id}::uuid)`
          : undefined,
      ),
      NOTIFICATIONS_PAGE_SIZE + 1,
    ),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt), stillTrue)),
  ]);
  const page = rows.slice(0, NOTIFICATIONS_PAGE_SIZE);
  const last = page.at(-1);
  return {
    items: page.flatMap((r) => r.item ?? []),
    nextCursor: rows.length > NOTIFICATIONS_PAGE_SIZE && last ? encodePostCursor(last.key) : null,
    unreadCount: unread?.count ?? 0,
  };
}

/**
 * Marks some of the user's notifications read, or all of them. Idempotent; ids that aren't theirs
 * change nothing.
 */
export async function markNotificationsRead(
  userId: string,
  ids: readonly string[] | 'all',
): Promise<void> {
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.userId, userId),
        isNull(notifications.readAt),
        ids === 'all' ? undefined : inArray(notifications.id, [...ids]),
      ),
    );
}

// ── Pushing them ─────────────────────────────────────────────────────────────

/** Sends a saved notification to its owner's phones, unless they've seen it or turned it off. */
export async function pushNotification(id: string): Promise<void> {
  const [row] = await db
    .select({
      userId: notifications.userId,
      type: notifications.type,
      createdAt: notifications.createdAt,
      readAt: notifications.readAt,
      skills: users.skills,
    })
    .from(notifications)
    .innerJoin(users, eq(users.id, notifications.userId))
    .where(eq(notifications.id, id));
  if (!row || row.readAt) return;
  const settings = await getNotificationSettings(row.userId);
  if (!settings[SETTING[row.type]]) return;
  const [loaded] = await loadNotifications(row.userId, eq(notifications.id, id), 1);
  if (!loaded?.item) return;

  if (isGrouped(row.type)) {
    await redis.set(lastPushKey(id), Date.now(), 'PX', GROUP_QUIET_MS);
  }
  // With the time, because a grouped notification is news again after the next like.
  const event = `${id}:${row.createdAt.getTime()}`;
  await sendPush(row.userId, event, pushContent(loaded.item, row.skills));
}
