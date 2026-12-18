import { Router } from 'express';
import { z } from 'zod';

import { CODE_LANGUAGES } from '../lib/code-languages.js';
import { currentProfile, currentUser, requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rate-limit.js';
import { validate, validated } from '../middleware/validate.js';
import {
  createComment,
  listComments,
  REACTIONS,
  setReaction,
} from '../services/post-engagement.service.js';
import { createPost, getPost } from '../services/posts.service.js';
import { githubOwnerSchema, githubRepoNameSchema } from './github.js';

export const postsRouter = Router();

export const POST_MAX_LENGTH = 500;
export const MAX_TAGS = 5;
export const CODE_MAX_LENGTH = 5_000;
export const POSTS_PER_MINUTE = 10;
export const COMMENT_MAX_LENGTH = 500;
export const COMMENTS_PER_MINUTE = 20;
/** Likes, reposts and bookmarks together: generous, it only stops scripts hammering the API. */
export const REACTIONS_PER_MINUTE = 120;

/** `#Rust`, ` rust ` → `rust`. Letters, digits and `+ # . -` (c++, c#, next.js, react-native). */
export const tagSchema = z
  .string()
  .trim()
  .transform((tag) => tag.replace(/^#+/, '').toLowerCase())
  .pipe(
    z
      .string()
      .regex(/^[a-z0-9][a-z0-9+#.-]{0,29}$/, 'tags are up to 30 letters, digits or + # . -'),
  );

const codeAttachment = z.object({
  type: z.literal('code'),
  language: z.enum(CODE_LANGUAGES),
  filename: z
    .string()
    .trim()
    .max(80)
    .regex(/^[^/\\]*$/, 'a file name, without folders')
    .optional()
    .transform((name) => name || undefined),
  code: z
    .string()
    .max(CODE_MAX_LENGTH)
    .refine((code) => code.trim().length > 0, 'add some code')
    // Trailing blank lines only add height to the card.
    .transform((code) => code.replace(/\s+$/, '')),
});

const imageAttachment = z.object({
  type: z.literal('image'),
  url: z.url({ protocol: /^https?$/ }).max(2048),
  alt: z.string().trim().max(300).default(''),
  /** Width / height. Wider than 5:1 or taller than 1:5 doesn't fit a card. */
  aspectRatio: z.number().min(0.2).max(5),
});

const repoAttachment = z.object({
  type: z.literal('repo'),
  owner: githubOwnerSchema,
  name: githubRepoNameSchema,
});

export const newPostSchema = {
  body: z.strictObject({
    body: z.string().trim().min(1, 'write something').max(POST_MAX_LENGTH),
    tags: z
      .array(tagSchema)
      .max(MAX_TAGS, `up to ${MAX_TAGS} tags`)
      .default([])
      .transform((tags) => [...new Set(tags)]),
    attachment: z
      .discriminatedUnion('type', [codeAttachment, imageAttachment, repoAttachment])
      .optional(),
  }),
};

/**
 * Publishes a post: 201 with it as the feed shows it. Limited to POSTS_PER_MINUTE per user
 * (429 RATE_LIMITED, with Retry-After). Images must already be uploaded to the author's folder on
 * Cloudinary (POST /uploads/post-images); repos are looked up on GitHub (404 REPO_NOT_FOUND).
 */
postsRouter.post(
  '/',
  requireAuth(),
  rateLimit({
    name: 'posts',
    limit: POSTS_PER_MINUTE,
    windowSeconds: 60,
    key: (req) => currentProfile(req).id,
  }),
  validate(newPostSchema),
  async (req, res) => {
    const { body } = validated(res, newPostSchema);
    const post = await createPost(
      { id: currentProfile(req).id, firebaseUid: currentUser(req).uid },
      body,
    );
    res.status(201).set('Cache-Control', 'no-store').json(post);
  },
);

const postIdSchema = { params: z.object({ id: z.guid('not a post id') }) };
const commentsPageSchema = {
  ...postIdSchema,
  query: z.object({ cursor: z.string().max(300).optional() }),
};
const newCommentSchema = {
  ...postIdSchema,
  body: z.strictObject({
    body: z.string().trim().min(1, 'write something').max(COMMENT_MAX_LENGTH),
  }),
};

/** One post as the viewer sees it, for the post screen. 404 POST_NOT_FOUND. */
postsRouter.get('/:id', requireAuth(), validate(postIdSchema), async (req, res) => {
  const { params } = validated(res, postIdSchema);
  res
    .set('Cache-Control', 'private, no-store')
    .json(await getPost(params.id, currentProfile(req).id));
});

const reactionLimit = rateLimit({
  name: 'reactions',
  limit: REACTIONS_PER_MINUTE,
  windowSeconds: 60,
  key: (req) => currentProfile(req).id,
});

/**
 * POST /posts/:id/like (repost, bookmark) turns it on, DELETE turns it off. Both are idempotent and
 * answer `{ active, count }`: the viewer's state and the post's new count. 404 POST_NOT_FOUND.
 */
for (const reaction of REACTIONS) {
  for (const active of [true, false]) {
    postsRouter[active ? 'post' : 'delete'](
      `/:id/${reaction}`,
      requireAuth(),
      reactionLimit,
      validate(postIdSchema),
      async (req, res) => {
        const { params } = validated(res, postIdSchema);
        res
          .set('Cache-Control', 'no-store')
          .json(await setReaction(reaction, currentProfile(req).id, params.id, active));
      },
    );
  }
}

/** A post's comments, oldest first, 20 a page: `{ items, nextCursor }`. 404 POST_NOT_FOUND. */
postsRouter.get('/:id/comments', requireAuth(), validate(commentsPageSchema), async (req, res) => {
  const { params, query } = validated(res, commentsPageSchema);
  res
    .set('Cache-Control', 'private, no-store')
    .json(
      await listComments(params.id, { viewerId: currentProfile(req).id, cursor: query.cursor }),
    );
});

/** Adds a comment: 201 with it. Limited to COMMENTS_PER_MINUTE per user. 404 POST_NOT_FOUND. */
postsRouter.post(
  '/:id/comments',
  requireAuth(),
  rateLimit({
    name: 'comments',
    limit: COMMENTS_PER_MINUTE,
    windowSeconds: 60,
    key: (req) => currentProfile(req).id,
  }),
  validate(newCommentSchema),
  async (req, res) => {
    const { params, body } = validated(res, newCommentSchema);
    const comment = await createComment(params.id, currentProfile(req).id, body.body);
    res.status(201).set('Cache-Control', 'no-store').json(comment);
  },
);
