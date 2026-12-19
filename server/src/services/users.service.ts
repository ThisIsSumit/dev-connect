import { and, asc, desc, eq, inArray, ne, type SQL, sql } from 'drizzle-orm';

import { db } from '../db/client.js';
import { qualified } from '../db/qualified.js';
import { follows, posts, users } from '../db/schema/index.js';
import { AppError, conflict } from '../lib/errors.js';
import { enqueueNotification } from '../jobs/queues.js';
import { isReservedHandle } from '../lib/handles.js';
import { postgresError } from '../lib/postgres-error.js';
import { removeProfileImages } from './profile-images.service.js';

export interface AuthProfile {
  id: string;
  handle: string;
  /** Null when they don't sign in with GitHub. */
  githubId: string | null;
}

/** The DevConnect profile linked to a Firebase account, or null before they've created one. */
export async function findProfileByFirebaseUid(firebaseUid: string): Promise<AuthProfile | null> {
  const [row] = await db
    .select({ id: users.id, handle: users.handle, githubId: users.githubId })
    .from(users)
    .where(eq(users.firebaseUid, firebaseUid))
    .limit(1);
  return row ?? null;
}

/** Remembers which GitHub account someone signs in with, for their contribution graph. */
export async function setGitHubId(userId: string, githubId: string | null): Promise<void> {
  await db.update(users).set({ githubId }).where(eq(users.id, userId));
}

export async function getGitHubId(userId: string): Promise<string | null> {
  const [row] = await db
    .select({ githubId: users.githubId })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return row?.githubId ?? null;
}

/** A profile as the app's `User` type (app/src/lib/types.ts). Optional fields are left out when empty. */
export interface PublicUser {
  id: string;
  name: string;
  handle: string;
  headline: string;
  bio?: string;
  location?: string;
  website?: string;
  avatarUrl?: string;
  coverUrl?: string;
  openToWork: boolean;
  skills: string[];
  stats: { followers: number; following: number; posts: number };
  /** Whether the signed-in viewer follows them. Left out for anonymous requests. */
  isFollowing?: boolean;
  joinedAt: string;
}

/** The app's `FollowSuggestion`. */
export interface FollowSuggestion {
  user: PublicUser;
  reason: string;
  mutualFollowers: number;
}

const userId = qualified(users, 'id');
const postCount = sql<number>`(select count(*)::int from ${posts} where ${qualified(posts, 'author_id')} = ${userId})`;

/** Columns for `PublicUser`, with the viewer's follow state when there is a viewer. */
function userColumns(viewerId?: string) {
  return {
    id: users.id,
    name: users.name,
    handle: users.handle,
    headline: users.headline,
    bio: users.bio,
    location: users.location,
    website: users.website,
    avatarUrl: users.avatarUrl,
    coverUrl: users.coverUrl,
    openToWork: users.openToWork,
    skills: users.skills,
    createdAt: users.createdAt,
    followers: users.followersCount,
    following: users.followingCount,
    posts: postCount,
    isFollowing: viewerId
      ? sql<boolean>`exists(select 1 from ${follows} where ${qualified(follows, 'follower_id')} = ${viewerId} and ${qualified(follows, 'followee_id')} = ${userId})`
      : sql<null>`null`,
  };
}

type UserRowWithStats = {
  id: string;
  name: string;
  handle: string;
  headline: string;
  bio: string | null;
  location: string | null;
  website: string | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  openToWork: boolean;
  skills: string[];
  createdAt: Date;
  followers: number;
  following: number;
  posts: number;
  isFollowing: boolean | null;
};

export function toPublicUser(row: UserRowWithStats): PublicUser {
  return {
    id: row.id,
    name: row.name,
    handle: row.handle,
    headline: row.headline,
    ...(row.bio ? { bio: row.bio } : {}),
    ...(row.location ? { location: row.location } : {}),
    ...(row.website ? { website: row.website } : {}),
    ...(row.avatarUrl ? { avatarUrl: row.avatarUrl } : {}),
    ...(row.coverUrl ? { coverUrl: row.coverUrl } : {}),
    openToWork: row.openToWork,
    skills: row.skills,
    stats: { followers: row.followers, following: row.following, posts: row.posts },
    ...(row.isFollowing === null ? {} : { isFollowing: row.isFollowing }),
    joinedAt: row.createdAt.toISOString(),
  };
}

async function findUser(where: SQL, viewerId?: string): Promise<PublicUser | null> {
  const [row] = await db.select(userColumns(viewerId)).from(users).where(where).limit(1);
  return row ? toPublicUser(row) : null;
}

/** `viewerId`: the signed-in user's profile id, for `isFollowing`. */
export function getUserById(id: string, viewerId?: string): Promise<PublicUser | null> {
  return findUser(eq(users.id, id), viewerId);
}

/** Several users at once, by id, for lists of posts. Missing ids are left out of the map. */
export async function getUsersByIds(
  ids: readonly string[],
  viewerId?: string,
): Promise<Map<string, PublicUser>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select(userColumns(viewerId))
    .from(users)
    .where(inArray(users.id, [...ids]));
  return new Map(rows.map((row) => [row.id, toPublicUser(row)]));
}

/** A profile with its Firebase uid, which is how Firestore knows people in chat. */
export type ChatUser = PublicUser & { uid: string };

/** The people behind these Firebase uids. Unknown ones (deleted accounts) are left out. */
export async function getUsersByUids(
  uids: readonly string[],
  viewerId: string,
): Promise<ChatUser[]> {
  const rows = await db
    .select({ ...userColumns(viewerId), uid: users.firebaseUid })
    .from(users)
    .where(inArray(users.firebaseUid, [...uids]));
  return rows.map(({ uid, ...row }) => ({ ...toPublicUser(row), uid }));
}

/** Someone's Firebase uid, to start a chat with them. */
export async function getUidByUserId(id: string): Promise<string | null> {
  const [row] = await db
    .select({ uid: users.firebaseUid })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  return row?.uid ?? null;
}

/** `handle` is matched lowercase, as handles are stored. */
export function getUserByHandle(handle: string, viewerId?: string): Promise<PublicUser | null> {
  return findUser(eq(users.handle, handle.toLowerCase()), viewerId);
}

export type HandleAvailability = {
  handle: string;
  available: boolean;
  /** Why not: someone has it, or it's on the reserved list. Null when available. */
  reason: 'taken' | 'reserved' | null;
};

/** `handle` must already be valid (handleSchema). */
export async function checkHandle(handle: string): Promise<HandleAvailability> {
  if (isReservedHandle(handle)) return { handle, available: false, reason: 'reserved' };
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.handle, handle))
    .limit(1);
  return row
    ? { handle, available: false, reason: 'taken' }
    : { handle, available: true, reason: null };
}

const handleTaken = () => conflict('That handle is taken. Try another.', 'HANDLE_TAKEN');
const handleReserved = () =>
  conflict("That handle isn't available. Try another.", 'HANDLE_RESERVED');

/** Turns a unique violation on handle or Firebase uid into a 409; anything else is rethrown. */
function rethrowUniqueViolation(err: unknown): never {
  const pg = postgresError(err);
  if (pg?.code === '23505' && pg.constraint === 'users_handle_unique') throw handleTaken();
  if (pg?.code === '23505' && pg.constraint === 'users_firebase_uid_unique') {
    throw conflict('You already have a profile', 'PROFILE_EXISTS');
  }
  throw err;
}

export type NewProfile = {
  handle: string;
  name: string;
  headline: string;
  skills: string[];
  openToWork: boolean;
  /** Handles to follow straight away (onboarding's suggestions). Unknown ones are skipped. */
  follow: string[];
};

/**
 * Creates the profile for a Firebase account, and its first follows, in one transaction.
 * 409 HANDLE_TAKEN / HANDLE_RESERVED / PROFILE_EXISTS. Returns the new profile as its owner sees it.
 */
export async function createProfile(firebaseUid: string, input: NewProfile): Promise<PublicUser> {
  if (isReservedHandle(input.handle)) throw handleReserved();

  const { id, followed } = await db
    .transaction(async (tx) => {
      const [row] = await tx
        .insert(users)
        .values({
          firebaseUid,
          handle: input.handle,
          name: input.name,
          headline: input.headline,
          skills: input.skills,
          openToWork: input.openToWork,
        })
        .returning({ id: users.id });
      if (!row) throw new Error('Insert into users returned no row');

      let targets: { id: string }[] = [];
      if (input.follow.length > 0) {
        targets = await tx
          .select({ id: users.id })
          .from(users)
          .where(and(inArray(users.handle, input.follow), ne(users.id, row.id)))
          // One order for everyone: the count trigger locks these rows as it goes, so two sign-ups
          // following the same people in different orders could deadlock.
          .orderBy(asc(users.id));
        if (targets.length > 0) {
          await tx
            .insert(follows)
            .values(targets.map((t) => ({ followerId: row.id, followeeId: t.id })))
            .onConflictDoNothing();
        }
      }
      return { id: row.id, followed: targets.map((t) => t.id) };
    })
    .catch(rethrowUniqueViolation);
  await Promise.all(
    followed.map((userId) => enqueueNotification({ type: 'follow', actorId: id, userId })),
  );

  const user = await getUserById(id, id);
  if (!user) throw new Error(`Profile ${id} vanished after insert`);
  return user;
}

export type ProfileChanges = Partial<{
  handle: string;
  name: string;
  headline: string;
  bio: string | null;
  location: string | null;
  website: string | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  skills: string[];
  openToWork: boolean;
}>;

/**
 * Updates the given fields only. 409 HANDLE_TAKEN / HANDLE_RESERVED for a new handle. The caller
 * has checked that image URLs are the user's own uploads; images they replace are deleted.
 */
export async function updateProfile(
  profile: AuthProfile,
  changes: ProfileChanges,
): Promise<PublicUser> {
  if (changes.handle !== undefined && changes.handle !== profile.handle) {
    if (isReservedHandle(changes.handle)) throw handleReserved();
  }
  const replaced = await db
    .transaction(async (tx) => {
      // Locked, so of two changes at once the second sees (and cleans up) the first one's image.
      const [before] = await tx
        .select({ avatarUrl: users.avatarUrl, coverUrl: users.coverUrl })
        .from(users)
        .where(eq(users.id, profile.id))
        .for('update');
      await tx.update(users).set(changes).where(eq(users.id, profile.id));
      return (['avatarUrl', 'coverUrl'] as const).map((key) =>
        changes[key] !== undefined && changes[key] !== before?.[key] ? before?.[key] : null,
      );
    })
    .catch(rethrowUniqueViolation);
  await removeProfileImages(replaced);

  const user = await getUserById(profile.id, profile.id);
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'Your profile no longer exists');
  return user;
}

/**
 * Developers to follow, for someone who works with `skills`: most skills in common first, then
 * the most followed. Excludes `excludeUserId` (the viewer, once they have a profile).
 */
export async function suggestDevelopers(
  skills: readonly string[],
  options: { excludeUserId?: string; limit: number },
): Promise<FollowSuggestion[]> {
  const wanted = [...new Set(skills.map((s) => s.toLowerCase()))];
  const shared =
    wanted.length > 0
      ? sql<
          string[]
        >`array(select s from unnest(${users.skills}) as s where lower(s) in (${sql.join(
          wanted.map((s) => sql`${s}`),
          sql`, `,
        )}))`
      : sql<string[]>`'{}'::text[]`;

  const rows = await db
    .select({ ...userColumns(), shared })
    .from(users)
    .where(options.excludeUserId ? ne(users.id, options.excludeUserId) : undefined)
    .orderBy(desc(sql`cardinality(${shared})`), desc(users.followersCount), asc(users.createdAt))
    .limit(options.limit);

  return rows.map((row) => ({
    user: toPublicUser(row),
    reason:
      row.shared.length > 0
        ? `Also works with ${row.shared.slice(0, 2).join(' and ')}`
        : 'Popular on DevConnect',
    mutualFollowers: 0,
  }));
}

/**
 * Deletes the profile and, through the foreign keys, everything that hangs off it: posts and
 * their comments, likes, reposts and bookmarks, follows, projects, notifications and settings.
 * Jobs they shared stay, without the "shared by". Their photo and cover are deleted from Cloudinary.
 * The Firebase account is the app's to delete.
 */
export async function deleteProfile(id: string): Promise<void> {
  const [deleted] = await db
    .delete(users)
    .where(eq(users.id, id))
    .returning({ avatarUrl: users.avatarUrl, coverUrl: users.coverUrl });
  if (deleted) await removeProfileImages([deleted.avatarUrl, deleted.coverUrl]);
}
