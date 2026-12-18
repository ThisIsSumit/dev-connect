import { create } from 'zustand';

import type { PostDraft } from './draft';

/**
 * A post that failed to send, kept so the composer can reopen it instead of the user retyping
 * it. The feed shows a banner while it's here.
 */
type FailedPostState = {
  failed: { draft: PostDraft; message: string } | null;
  fail: (draft: PostDraft, message: string) => void;
  clear: () => void;
};

export const useFailedPost = create<FailedPostState>()((set) => ({
  failed: null,
  fail: (draft, message) => set({ failed: { draft, message } }),
  clear: () => set({ failed: null }),
}));
