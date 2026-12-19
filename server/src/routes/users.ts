import { Router } from 'express';
import { z } from 'zod';

import { isTimeZone } from '../lib/activity.js';
import { conflict, notFound } from '../lib/errors.js';
import { handleLookupSchema, handleSchema } from '../lib/handles.js';
import { currentProfile, currentUser, optionalAuth, requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rate-limit.js';
import { validate, validated } from '../middleware/validate.js';
import { getContributions } from '../services/activity.service.js';
import {
  FOLLOW_LISTS,
  FOLLOWS_PAGE_SIZE,
  listFollows,
  setFollow,
} from '../services/follows.service.js';
import { listPostsByAuthor } from '../services/posts.service.js';
import { assertOwnProfileImage } from '../services/profile-images.service.js';
import { listProjects } from '../services/projects.service.js';
import {
  getNotificationSettings,
  NOTIFICATION_KINDS,
  type NotificationKind,
  updateNotificationSettings,
} from '../services/settings.service.js';
import {
  createProfile,
  deleteProfile,
  getUidByUserId,
  getUserByHandle,
  getUserById,
  getUsersByUids,
  type PublicUser,
  updateProfile,
} from '../services/users.service.js';

export const usersRouter = Router();

export const MIN_SKILLS = 3;
export const MAX_SKILLS = 30;

/** Trimmed skill names, duplicates (any case) dropped, keeping the first spelling. */
const skillsSchema = z
  .array(z.string().trim().min(1).max(32))
  .max(MAX_SKILLS)
  .transform((skills) => {
    const seen = new Set<string>();
    return skills.filter((s) => {
      const key = s.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  })
  .pipe(z.array(z.string()).min(MIN_SKILLS, `pick at least ${MIN_SKILLS} skills`));

const nameSchema = z.string().trim().min(1).max(50);
const headlineSchema = z.string().trim().max(120);
/** Optional profile text: an empty string clears it (stored as null). */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => s || null)
    .nullable();

const createProfileSchema = {
  body: z.object({
    handle: handleSchema,
    name: nameSchema,
    headline: headlineSchema.default(''),
    skills: skillsSchema,
    openToWork: z.boolean().default(false),
    /** Handles to follow straight away (onboarding's suggestions). */
    follow: z.array(handleLookupSchema).max(20).default([]),
  }),
};

const updateProfileSchema = {
  body: z
    .strictObject({
      handle: handleSchema,
      name: nameSchema,
      headline: headlineSchema,
      bio: optionalText(280),
      location: optionalText(60),
      website: optionalText(200),
      /** From POST /uploads/profile-images. Null removes the image. */
      avatarUrl: z.string().min(1).max(500).nullable(),
      coverUrl: z.string().min(1).max(500).nullable(),
      skills: skillsSchema,
      openToWork: z.boolean(),
    })
    .partial()
    .refine((changes) => Object.keys(changes).length > 0, 'send at least one field to change'),
};

const handleParams = { params: z.object({ handle: handleLookupSchema }) };

/** Chat asks for everyone in the inbox at once. */
export const MAX_UIDS = 50;
const byUidSchema = {
  query: z.object({
    uids: z
      .string()
      .transform((s) => [...new Set(s.split(',').filter(Boolean))])
      .pipe(z.array(z.string().max(128)).min(1).max(MAX_UIDS)),
  }),
};

export const POSTS_PAGE_SIZE = 20;
const postsSchema = {
  ...handleParams,
  query: z.object({
    cursor: z.string().max(200).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(POSTS_PAGE_SIZE),
  }),
};

/** Follows and unfollows together: generous, it only stops scripts. */
export const FOLLOWS_PER_MINUTE = 60;
const followSchema = { params: z.object({ id: z.guid('not a user id') }) };
const followListSchema = {
  ...handleParams,
  query: z.object({
    cursor: z.string().max(200).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(FOLLOWS_PAGE_SIZE),
  }),
};

const activitySchema = {
  ...handleParams,
  query: z.object({
    /** IANA time zone the days are counted in, e.g. `Asia/Kolkata`. */
    tz: z.string().max(64).refine(isTimeZone, 'not a known time zone').default('UTC'),
  }),
};

const settingsSchema = {
  body: z
    .strictObject(
      Object.fromEntries(NOTIFICATION_KINDS.map((k) => [k, z.boolean()])) as Record<
        NotificationKind,
        z.ZodBoolean
      >,
    )
    .partial()
    .refine((changes) => Object.keys(changes).length > 0, 'send at least one setting to change'),
};

async function findUser(handle: string, viewerId?: string): Promise<PublicUser> {
  const user = await getUserByHandle(handle, viewerId);
  if (!user) throw notFound(`No one has the handle @${handle}`, 'USER_NOT_FOUND');
  return user;
}

/**
 * The last step of onboarding: creates the signed-in account's profile. 201 User.
 * 409 PROFILE_EXISTS, HANDLE_TAKEN or HANDLE_RESERVED.
 */
usersRouter.post(
  '/me',
  requireAuth({ profile: false }),
  validate(createProfileSchema),
  async (req, res) => {
    const user = currentUser(req);
    if (user.profile) throw conflict('You already have a profile', 'PROFILE_EXISTS');
    const { body } = validated(res, createProfileSchema);
    const profile = await createProfile(user.uid, body);
    res.status(201).set('Cache-Control', 'no-store').json(profile);
  },
);

/** The signed-in user's profile. 403 PROFILE_REQUIRED before onboarding (the app's cue for it). */
usersRouter.get('/me', requireAuth(), async (req, res) => {
  const { id } = currentProfile(req);
  const profile = await getUserById(id, id);
  if (!profile) throw notFound('Your profile no longer exists', 'USER_NOT_FOUND');
  res.set('Cache-Control', 'no-store').json(profile);
});

/**
 * Changes only the fields sent. 200 User; 409 HANDLE_TAKEN or HANDLE_RESERVED; 400
 * IMAGE_URL_INVALID for an image that isn't the user's own upload.
 */
usersRouter.patch('/me', requireAuth(), validate(updateProfileSchema), async (req, res) => {
  const { body } = validated(res, updateProfileSchema);
  const { uid } = currentUser(req);
  if (body.avatarUrl) assertOwnProfileImage('avatar', body.avatarUrl, uid);
  if (body.coverUrl) assertOwnProfileImage('cover', body.coverUrl, uid);
  const profile = await updateProfile(currentProfile(req), body);
  res.set('Cache-Control', 'no-store').json(profile);
});

/**
 * Deletes the profile and everything it owns. 204. The app deletes the Firebase account after
 * this succeeds, so a failure here leaves the user able to sign in and try again.
 */
usersRouter.delete('/me', requireAuth(), async (req, res) => {
  await deleteProfile(currentProfile(req).id);
  res.status(204).end();
});

/** Which notifications the signed-in user gets. All on until changed. */
usersRouter.get('/me/settings', requireAuth(), async (req, res) => {
  const settings = await getNotificationSettings(currentProfile(req).id);
  res.set('Cache-Control', 'no-store').json(settings);
});

/** Changes only the settings sent; 200 with all of them. */
usersRouter.patch('/me/settings', requireAuth(), validate(settingsSchema), async (req, res) => {
  const { body } = validated(res, settingsSchema);
  const settings = await updateNotificationSettings(currentProfile(req).id, body);
  res.set('Cache-Control', 'no-store').json(settings);
});

/**
 * The people behind Firebase uids, for chat: `?uids=a,b` (50 at most) → `(User & { uid })[]`, in no
 * particular order. Uids without a profile are left out. `by-uid` can't be a handle: no `-` in those.
 */
usersRouter.get('/by-uid', requireAuth(), validate(byUidSchema), async (req, res) => {
  const { query } = validated(res, byUidSchema);
  const people = await getUsersByUids(query.uids, currentProfile(req).id);
  res.set('Cache-Control', 'no-store').json(people);
});

/**
 * Public. 404 USER_NOT_FOUND. Signed-in viewers also get `isFollowing` and the person's `uid`,
 * which the app needs to open a chat with them.
 */
usersRouter.get('/:handle', optionalAuth, validate(handleParams), async (req, res) => {
  const { params } = validated(res, handleParams);
  const viewerId = req.user?.profile?.id;
  const user = await findUser(params.handle, viewerId);
  const uid = viewerId ? await getUidByUserId(user.id) : null;
  res.json(uid ? { ...user, uid } : user);
});

/** Their posts, newest first: `{ items, nextCursor }`. 400 INVALID_CURSOR. */
usersRouter.get('/:handle/posts', optionalAuth, validate(postsSchema), async (req, res) => {
  const { params, query } = validated(res, postsSchema);
  const viewerId = req.user?.profile?.id;
  const author = await findUser(params.handle, viewerId);
  res.json(await listPostsByAuthor(author, { viewerId, cursor: query.cursor, limit: query.limit }));
});

/**
 * Follow and unfollow, by user id. Idempotent; 200 `{ following, followers }`, the follower count
 * being theirs afterwards. 400 CANNOT_FOLLOW_SELF, 404 USER_NOT_FOUND.
 */
const limitFollows = rateLimit({
  name: 'follows',
  limit: FOLLOWS_PER_MINUTE,
  windowSeconds: 60,
  key: (req) => currentProfile(req).id,
});
for (const [method, following] of [
  ['post', true],
  ['delete', false],
] as const) {
  usersRouter[method](
    '/:id/follow',
    requireAuth(),
    limitFollows,
    validate(followSchema),
    async (req, res) => {
      const { params } = validated(res, followSchema);
      const state = await setFollow(currentProfile(req).id, params.id, following);
      res.set('Cache-Control', 'no-store').json(state);
    },
  );
}

/**
 * Who follows them, and who they follow, most recent first: `{ items: User[], nextCursor }`.
 * 400 INVALID_CURSOR, 404 USER_NOT_FOUND.
 */
for (const list of FOLLOW_LISTS) {
  usersRouter.get(
    `/:handle/${list}`,
    optionalAuth,
    validate(followListSchema),
    async (req, res) => {
      const { params, query } = validated(res, followListSchema);
      const viewerId = req.user?.profile?.id;
      const user = await findUser(params.handle, viewerId);
      res
        .set('Cache-Control', 'private, no-store')
        .json(await listFollows(list, user.id, { viewerId, ...query }));
    },
  );
}

/** Their projects (the Projects tab), pinned first. */
usersRouter.get('/:handle/repos', validate(handleParams), async (_req, res) => {
  const { params } = validated(res, handleParams);
  const user = await findUser(params.handle);
  res.json(await listProjects(user));
});

/**
 * The contribution graph: 140 days, oldest first, with each day's level (0-4). From GitHub for
 * people who sign in with it (502 GITHUB_UNAVAILABLE); otherwise their posts, comments and likes
 * here, counted in `tz`.
 */
usersRouter.get('/:handle/activity', validate(activitySchema), async (_req, res) => {
  const { params, query } = validated(res, activitySchema);
  const user = await findUser(params.handle);
  res.set('Cache-Control', 'private, max-age=60').json(await getContributions(user.id, query.tz));
});
