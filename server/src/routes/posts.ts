import { Router } from 'express';
import { z } from 'zod';

import { CODE_LANGUAGES } from '../lib/code-languages.js';
import { currentProfile, currentUser, requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rate-limit.js';
import { validate, validated } from '../middleware/validate.js';
import { createPost } from '../services/posts.service.js';
import { githubOwnerSchema, githubRepoNameSchema } from './github.js';

export const postsRouter = Router();

export const POST_MAX_LENGTH = 500;
export const MAX_TAGS = 5;
export const CODE_MAX_LENGTH = 5_000;
export const POSTS_PER_MINUTE = 10;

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
