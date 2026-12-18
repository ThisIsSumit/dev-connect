import type { Repo } from '@/lib/types';

import type { CodeLanguage } from './languages';

// The API's limits (server/src/routes/posts.ts).
export const POST_MAX_LENGTH = 500;
export const MAX_TAGS = 5;
export const CODE_MAX_LENGTH = 5_000;
export const FILENAME_MAX_LENGTH = 80;
export const ALT_MAX_LENGTH = 300;
/** Longest side of an uploaded image, in pixels. */
export const IMAGE_MAX_SIDE = 1600;

export type ImageUpload =
  | { status: 'uploading'; progress: number }
  | { status: 'done'; url: string; path?: string }
  | { status: 'error'; message: string };

export type RepoLookup =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; repo: Repo }
  | { status: 'error'; message: string };

/** A post can carry one attachment (the API enforces it too). */
export type DraftAttachment =
  | { type: 'code'; language: CodeLanguage; filename: string; code: string }
  | {
      type: 'image';
      /** The compressed local file, shown while uploading. */
      localUri: string;
      width: number;
      height: number;
      alt: string;
      upload: ImageUpload;
    }
  | { type: 'repo'; input: string; lookup: RepoLookup };

export type PostDraft = {
  body: string;
  tags: readonly string[];
  attachment: DraftAttachment | null;
};

export const EMPTY_DRAFT: PostDraft = { body: '', tags: [], attachment: null };

const TAG_PATTERN = /^[a-z0-9][a-z0-9+#.-]{0,29}$/;

/** `#Rust` → `rust`, or null if it can't be a tag (same rule as the API). */
export function normalizeTag(input: string): string | null {
  const tag = input.trim().replace(/^#+/, '').toLowerCase();
  return TAG_PATTERN.test(tag) ? tag : null;
}

/** `owner/name`, `github.com/owner/name`, or a full GitHub URL (with .git, /tree/main, …). */
export function parseRepoInput(input: string): { owner: string; name: string } | null {
  const text = input
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^(www\.)?github\.com\//i, '');
  const match =
    /^([A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38})\/([A-Za-z0-9._-]{1,100})(?:[/?#].*)?$/.exec(
      text,
    );
  if (!match?.[1] || !match[2]) return null;
  const name = match[2].replace(/\.git$/i, '');
  if (!name || name === '.' || name === '..') return null;
  return { owner: match[1], name };
}

/** Why Post is disabled, or null when the draft can be posted. */
export function draftProblem(draft: PostDraft): string | null {
  const body = draft.body.trim();
  if (!body) return 'Write something to post.';
  if (draft.body.length > POST_MAX_LENGTH) return `Keep it under ${POST_MAX_LENGTH} characters.`;
  const attachment = draft.attachment;
  if (attachment?.type === 'code' && !attachment.code.trim())
    return 'Add some code, or remove the block.';
  if (attachment?.type === 'image' && attachment.upload.status !== 'done') {
    return attachment.upload.status === 'error'
      ? 'The image didn’t upload.'
      : 'Uploading the image…';
  }
  if (attachment?.type === 'repo' && attachment.lookup.status !== 'done') {
    return 'Add the repository, or remove it.';
  }
  return null;
}

/** Whether closing would lose anything the user typed or attached. */
export function isDraftEmpty(draft: PostDraft): boolean {
  return !draft.body.trim() && draft.tags.length === 0 && draft.attachment === null;
}
