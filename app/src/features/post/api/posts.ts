import { type InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useCurrentUser } from '@/features/profile/api/profile';
import { api, ApiError, errorMessage, featureKey, flattenPages, USE_MOCKS } from '@/lib/api';
import { useAuthStore } from '@/lib/stores/auth';
import { GUEST_PROFILE_KEY } from '@/lib/stores/local-profiles';
import { useLocalPostsStore } from '@/lib/stores/local-posts';
import { deletePostImage, type Upload, uploadPostImage } from '@/lib/storage';
import type { Page, Post, PostAttachment, Repo, User } from '@/lib/types';
import { allRepos } from '@/mocks';

import type { DraftAttachment, PostDraft } from '../draft';
import { useFailedPost } from '../draft-store';

// Creating posts follows `USE_MOCKS.posts`: mocked, uploads, repo lookups and new posts stay on
// the device; live, they go to Cloudinary (signed by the API), GET /github/repos and POST /posts.

const accountKey = () => useAuthStore.getState().user?.uid ?? GUEST_PROFILE_KEY;

/**
 * Posts written on this device by the signed-in account, newest first. They were saved with the
 * profile as it was then, so your name and photo are filled in as they are now.
 */
export function useLocalPosts(): readonly Post[] {
  const account = useAuthStore((s) => s.user?.uid ?? GUEST_PROFILE_KEY);
  const posts = useLocalPostsStore((s) => s.byAccount[account]) ?? NO_POSTS;
  const me = useCurrentUser().data;
  return useMemo(() => (me ? posts.map((p) => ({ ...p, author: me })) : posts), [posts, me]);
}
const NO_POSTS: readonly Post[] = [];

// ── Repo cards ───────────────────────────────────────────────────────────────

const REPO_STALE_MS = 5 * 60_000;
const MOCK_DELAY_MS = 400;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** GET /github/repos/:owner/:name: the card for a public repository (404 REPO_NOT_FOUND). */
export function useRepoLookup() {
  const queryClient = useQueryClient();
  return (owner: string, name: string) =>
    queryClient.fetchQuery<Repo>({
      queryKey: featureKey('posts', 'repo', owner.toLowerCase(), name.toLowerCase()),
      staleTime: REPO_STALE_MS,
      retry: false,
      meta: { persist: false },
      queryFn: async ({ signal }) => {
        if (!USE_MOCKS.posts) {
          return api.get<Repo>(
            `/github/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`,
            { signal },
          );
        }
        await wait(MOCK_DELAY_MS);
        const repo = allRepos.find(
          (r) =>
            r.owner.toLowerCase() === owner.toLowerCase() &&
            r.name.toLowerCase() === name.toLowerCase(),
        );
        if (!repo) {
          throw new ApiError(404, 'REPO_NOT_FOUND', `No public GitHub repository ${owner}/${name}`);
        }
        return repo;
      },
    });
}

// ── Image uploads ────────────────────────────────────────────────────────────

const MOCK_UPLOAD_STEPS = 8;

/**
 * Uploads the composer's image (Cloudinary, signed by the API, when live). Mocked, it pretends: progress ticks
 * up and the local file is the "uploaded" URL.
 */
export function startImageUpload(localUri: string, onProgress: (fraction: number) => void): Upload {
  if (!USE_MOCKS.posts) return uploadPostImage(localUri, onProgress);
  let cancelled = false;
  const done = (async () => {
    for (let step = 1; step <= MOCK_UPLOAD_STEPS; step++) {
      await wait(MOCK_DELAY_MS / 4);
      if (cancelled) throw new Error('Upload cancelled');
      onProgress(step / MOCK_UPLOAD_STEPS);
    }
    return { url: localUri, path: '' };
  })();
  return { done, cancel: () => (cancelled = true) };
}

/** Deletes an upload the user removed or discarded. */
export function discardImageUpload(path: string | undefined): void {
  if (path && !USE_MOCKS.posts) void deletePostImage(path);
}

// ── Posting ──────────────────────────────────────────────────────────────────

type NewPostBody = {
  body: string;
  tags: readonly string[];
  attachment?:
    | { type: 'code'; language: string; filename?: string; code: string }
    | { type: 'image'; url: string; alt: string; aspectRatio: number }
    | { type: 'repo'; owner: string; name: string };
};

const clampRatio = (ratio: number) => Math.min(5, Math.max(0.2, ratio));

function requestAttachment(attachment: DraftAttachment | null): NewPostBody['attachment'] {
  switch (attachment?.type) {
    case undefined:
      return undefined;
    case 'code':
      return {
        type: 'code',
        language: attachment.language,
        filename: attachment.filename.trim() || undefined,
        code: attachment.code,
      };
    case 'image':
      if (attachment.upload.status !== 'done') throw new Error('Image not uploaded');
      return {
        type: 'image',
        url: attachment.upload.url,
        alt: attachment.alt.trim(),
        aspectRatio: clampRatio(attachment.width / attachment.height),
      };
    case 'repo':
      if (attachment.lookup.status !== 'done') throw new Error('Repository not looked up');
      return {
        type: 'repo',
        owner: attachment.lookup.repo.owner,
        name: attachment.lookup.repo.name,
      };
  }
}

/** How the post looks before the API answers: the feed shows it straight away. */
function optimisticAttachment(attachment: DraftAttachment | null): PostAttachment | undefined {
  switch (attachment?.type) {
    case undefined:
      return undefined;
    case 'code':
      return {
        type: 'code',
        language: attachment.language,
        ...(attachment.filename.trim() ? { filename: attachment.filename.trim() } : {}),
        code: attachment.code.replace(/\s+$/, ''),
      };
    case 'image':
      return {
        type: 'image',
        // The local file: already on screen, so no flash while the remote copy loads.
        uri: attachment.localUri,
        alt: attachment.alt.trim(),
        aspectRatio: clampRatio(attachment.width / attachment.height),
      };
    case 'repo':
      return attachment.lookup.status === 'done'
        ? { type: 'repo', repo: attachment.lookup.repo }
        : undefined;
  }
}

export function draftToRequest(draft: PostDraft): NewPostBody {
  const attachment = requestAttachment(draft.attachment);
  return { body: draft.body.trim(), tags: draft.tags, ...(attachment ? { attachment } : {}) };
}

type CreatePostInput = { draft: PostDraft; author: User };

/**
 * POST /posts, optimistically: the post goes on top of the feed and the profile at once (as
 * `sending`), and the composer can close. If it fails, it's taken off again and the draft is
 * kept (useFailedPost) for the feed's "wasn't posted" banner.
 */
export function useCreatePost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ draft }: CreatePostInput & { tempId: string }): Promise<Post | null> => {
      if (USE_MOCKS.posts) return null;
      return api.post<Post>('/posts', draftToRequest(draft));
    },
    onMutate: ({ draft, author, tempId }) => {
      const attachment = optimisticAttachment(draft.attachment);
      useLocalPostsStore.getState().add(accountKey(), {
        id: tempId,
        author,
        kind: 'post',
        createdAt: new Date().toISOString(),
        body: draft.body.trim(),
        ...(attachment ? { attachment } : {}),
        tags: draft.tags,
        stats: { likes: 0, comments: 0, reposts: 0, bookmarks: 0 },
        viewer: { liked: false, reposted: false, bookmarked: false },
      });
      useFailedPost.getState().clear();
    },
    onSuccess: (post, { tempId }) => {
      const store = useLocalPostsStore.getState();
      const account = accountKey();
      const local = store.byAccount[account]?.find((p) => p.id === tempId);
      // Live: the API's copy (real id, uploaded image URL). Mocked: the local post, now sent.
      const sent = post ?? local;
      if (sent) store.replace(account, tempId, sent);
      const feedReloaded = queryClient.invalidateQueries({ queryKey: featureKey('feed') });
      void queryClient.invalidateQueries({ queryKey: featureKey('profile', 'posts') });
      void queryClient.invalidateQueries({ queryKey: featureKey('profile', 'contributions') });
      void queryClient.invalidateQueries({ queryKey: featureKey('profile', 'me') });
      // Live: once the reloaded feed has the post, the local copy can go (a live profile loads it
      // too). If the feed is mocked or didn't load, the local copy keeps showing it.
      if (post && !USE_MOCKS.profile) {
        void feedReloaded.then(() => {
          const inFeed = queryClient
            .getQueriesData<InfiniteData<Page<Post>>>({ queryKey: featureKey('feed', 'posts') })
            .some(([, data]) => flattenPages(data).some((p) => p.id === post.id));
          if (inFeed) useLocalPostsStore.getState().remove(account, post.id);
        });
      }
    },
    onError: (error, { draft, tempId }) => {
      const account = accountKey();
      // An instant refusal (429, offline) would take the row away before FlashList has laid it
      // out, and FlashList 2.3 then throws "not enough layouts". Two frames let it settle.
      afterNextLayout(() => {
        useLocalPostsStore.getState().remove(account, tempId);
        useFailedPost.getState().fail(draft, errorMessage(error));
      });
    },
  });
}

const afterNextLayout = (run: () => void) =>
  requestAnimationFrame(() => requestAnimationFrame(run));

/** A temporary id for a post until the API gives it one. */
export const newLocalPostId = () =>
  `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
