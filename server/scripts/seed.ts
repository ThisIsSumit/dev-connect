/**
 * Loads the app's mock data (app/src/mocks) into the database, replacing everything in it.
 *   npm run db:seed
 * Set SEED_FIREBASE_UID to your Firebase uid to sign in as the mock current user, Alex Chen.
 *
 * Imports the mock modules directly, so the API serves exactly what the app shows today.
 * Not app/src/mocks/index.ts: it pulls in UI code (contributions → theme).
 */
import { sql } from 'drizzle-orm';

import { mockFollows } from '../../app/src/mocks/follows.js';
import { jobs as mockJobs } from '../../app/src/mocks/jobs.js';
import { notifications as mockNotifications } from '../../app/src/mocks/notifications.js';
import { allRepos, posts as mockPosts } from '../../app/src/mocks/posts.js';
import { currentUser, users as mockUsers } from '../../app/src/mocks/users.js';
import { db, pool } from '../src/db/client.js';
import {
  bookmarks,
  comments,
  follows,
  jobs,
  likes,
  type NewNotificationRow,
  type NewPostRow,
  notificationSettings,
  notifications,
  posts,
  projects,
  reposts,
  users,
} from '../src/db/schema/index.js';
import { env } from '../src/lib/env.js';
import { logger } from '../src/lib/logger.js';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type MockPost = (typeof mockPosts)[number];

/** Mock string id (e.g. `u_mara`, `p_ferro`) → database uuid. */
function idMap(label: string) {
  const ids = new Map<string, string>();
  return {
    set: (mockId: string, id: string) => ids.set(mockId, id),
    get(mockId: string): string {
      const id = ids.get(mockId);
      if (!id) throw new Error(`Seed: no ${label} for mock id "${mockId}"`);
      return id;
    },
  };
}

function attachmentColumns(post: MockPost): Partial<NewPostRow> {
  const a = post.attachment;
  if (!a) return {};
  switch (a.type) {
    case 'code':
      return { code: a.code, codeLang: a.language, codeFilename: a.filename ?? null };
    case 'repo':
      return { repo: a.repo };
    case 'image':
      return { imageUrl: a.uri, imageAlt: a.alt, imageAspectRatio: a.aspectRatio ?? null };
  }
}

async function seed(tx: Tx) {
  await tx.execute(
    sql`truncate ${users}, ${posts}, ${follows}, ${likes}, ${bookmarks}, ${reposts}, ${comments}, ${jobs}, ${notifications}, ${projects}, ${notificationSettings} cascade`,
  );

  // Users
  const userIds = idMap('user');
  const insertedUsers = await tx
    .insert(users)
    .values(
      mockUsers.map((u) => ({
        // Letters and digits only, like real uids: chat ids are two uids joined with "_".
        firebaseUid:
          (u.id === currentUser.id ? env.SEED_FIREBASE_UID : undefined) ??
          `seed${u.handle.replace(/[^A-Za-z0-9]/g, '')}`,
        handle: u.handle.toLowerCase(),
        name: u.name,
        headline: u.headline,
        bio: u.bio ?? null,
        location: u.location ?? null,
        website: u.website ?? null,
        skills: [...u.skills],
        openToWork: u.openToWork ?? false,
        createdAt: new Date(u.joinedAt),
      })),
    )
    .returning({ id: users.id, handle: users.handle });
  for (const row of insertedUsers) {
    const mock = mockUsers.find((u) => u.handle.toLowerCase() === row.handle);
    if (mock) userIds.set(mock.id, row.id);
  }
  const me = userIds.get(currentUser.id);

  // Projects: the mock repos whose owner is a mock user (the rest are other people's on GitHub).
  const handleIds = new Map(insertedUsers.map((u) => [u.handle, u.id]));
  const ownProjects = allRepos.flatMap((r) => {
    const userId = handleIds.get(r.owner.toLowerCase());
    return userId
      ? [
          {
            userId,
            name: r.name,
            description: r.description ?? null,
            language: r.language ?? null,
            stars: r.stars,
            license: r.license ?? null,
            pinned: r.pinned ?? false,
          },
        ]
      : [];
  });
  if (ownProjects.length) await tx.insert(projects).values(ownProjects);

  // Posts
  const postIds = idMap('post');
  for (const p of mockPosts) {
    const [row] = await tx
      .insert(posts)
      .values({
        authorId: userIds.get(p.author.id),
        kind: p.kind ?? 'post',
        status: p.status ?? null,
        body: p.body,
        ...attachmentColumns(p),
        tags: [...(p.tags ?? [])],
        createdAt: new Date(p.createdAt),
      })
      .returning({ id: posts.id });
    if (row) postIds.set(p.id, row.id);
  }

  // Jobs
  const jobIds = idMap('job');
  for (const j of mockJobs) {
    const [row] = await tx
      .insert(jobs)
      .values({
        title: j.title,
        company: j.company,
        location: j.location,
        mode: j.mode,
        salaryMin: j.salary?.min ?? null,
        salaryMax: j.salary?.max ?? null,
        salaryCurrency: j.salary?.currency ?? null,
        tags: [...j.tags],
        postedById: j.postedBy ? userIds.get(j.postedBy.id) : null,
        createdAt: new Date(j.postedAt),
      })
      .returning({ id: jobs.id });
    if (row) jobIds.set(j.id, row.id);
  }

  // The current user's own state: who they follow, what they liked, reposted and saved.
  const myFollows = mockUsers
    .filter((u) => u.isFollowing)
    .map((u) => ({ followerId: me, followeeId: userIds.get(u.id) }));
  if (myFollows.length) await tx.insert(follows).values(myFollows).onConflictDoNothing();
  for (const p of mockPosts) {
    const row = { userId: me, postId: postIds.get(p.id), createdAt: new Date(p.createdAt) };
    if (p.viewer?.liked) await tx.insert(likes).values(row).onConflictDoNothing();
    if (p.viewer?.reposted) await tx.insert(reposts).values(row).onConflictDoNothing();
    if (p.viewer?.bookmarked) await tx.insert(bookmarks).values(row).onConflictDoNothing();
  }

  // Notifications, plus the like / repost / follow / comment each one reports, so they agree.
  let skipped = 0;
  for (const n of mockNotifications) {
    const createdAt = new Date(n.createdAt);
    const actor = n.type === 'job' ? n.job.postedBy : n.actor;
    if (!actor) throw new Error(`Seed: nobody posted the job in ${n.id}`);
    const base = {
      userId: me,
      actorId: userIds.get(actor.id),
      readAt: n.read ? createdAt : null,
      createdAt,
    } satisfies Partial<NewNotificationRow>;
    let row: NewNotificationRow;
    switch (n.type) {
      case 'like':
      case 'repost': {
        const postId = postIds.get(n.post.id);
        const table = n.type === 'like' ? likes : reposts;
        await tx
          .insert(table)
          .values({ userId: base.actorId, postId, createdAt })
          .onConflictDoNothing();
        row = { ...base, type: n.type, postId };
        break;
      }
      case 'comment': {
        const postId = postIds.get(n.post.id);
        const [comment] = await tx
          .insert(comments)
          .values({ postId, authorId: base.actorId, body: n.excerpt, createdAt })
          .returning({ id: comments.id });
        row = { ...base, type: 'comment', postId, commentId: comment?.id ?? null };
        break;
      }
      case 'mention':
        row = { ...base, type: 'mention', postId: postIds.get(n.post.id) };
        break;
      case 'follow':
        await tx
          .insert(follows)
          .values({ followerId: base.actorId, followeeId: me, createdAt })
          .onConflictDoNothing();
        row = { ...base, type: 'follow' };
        break;
      case 'job':
        row = { ...base, type: 'job', jobId: jobIds.get(n.job.id) };
        break;
      case 'star':
        // Stars aren't tracked: projects have a count, not who starred them.
        skipped += 1;
        continue;
    }
    await tx.insert(notifications).values(row);
  }
  // Who the other mock people follow, most recent first (a minute apart keeps the order).
  // After the notifications, whose follows have their own dates.
  const now = Date.now();
  const theirFollows = Object.entries(mockFollows).flatMap(([handle, followees]) =>
    followees.map((followee, i) => ({
      followerId: userIds.get(mockUsers.find((u) => u.handle === handle)?.id ?? ''),
      followeeId: userIds.get(followee.id),
      createdAt: new Date(now - i * 60_000),
    })),
  );
  await tx.insert(follows).values(theirFollows).onConflictDoNothing();
  return { skipped };
}

async function main() {
  if (env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed: NODE_ENV is production and seeding deletes all data.');
  }
  const { skipped } = await db.transaction(seed);

  const counts = await db.execute<{ table: string; rows: number }>(sql`
    select 'users' as table, count(*)::int as rows from ${users}
    union all select 'posts', count(*)::int from ${posts}
    union all select 'follows', count(*)::int from ${follows}
    union all select 'likes', count(*)::int from ${likes}
    union all select 'bookmarks', count(*)::int from ${bookmarks}
    union all select 'reposts', count(*)::int from ${reposts}
    union all select 'comments', count(*)::int from ${comments}
    union all select 'jobs', count(*)::int from ${jobs}
    union all select 'notifications', count(*)::int from ${notifications}
    union all select 'projects', count(*)::int from ${projects}`);
  logger.info(
    Object.fromEntries(counts.rows.map((r) => [r.table, r.rows])),
    `seeded from app mocks${skipped ? ` (skipped ${skipped} star notification(s): stars aren't tracked)` : ''}`,
  );
  if (!env.SEED_FIREBASE_UID) {
    logger.info('Set SEED_FIREBASE_UID in .env and re-seed to sign in as @alexchen.');
  }
}

try {
  await main();
} catch (err) {
  logger.error({ err }, 'seed failed; nothing was changed');
  process.exitCode = 1;
} finally {
  await pool.end();
}
