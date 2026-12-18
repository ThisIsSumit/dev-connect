import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import { showToast } from '@/components/ui';
import { USE_MOCKS } from '@/lib/api';
import { tapHaptic } from '@/lib/haptics';
import { openTag } from '@/lib/navigation';
import { applyCommentCount, useCommentStore } from '@/lib/stores/comments';
import { applyReactions, isActive, type Reaction, useReactionStore } from '@/lib/stores/reactions';
import type { Post } from '@/lib/types';

import { addToBookmarks, isLocalPost, useReactionMutation } from '../api/engagement';

/**
 * What a list of PostCards needs. `apply` returns the post with this device's likes, reposts,
 * bookmarks and comments counted in; `cardProps` wires a card's buttons: the reactions flip at once
 * (and are saved when the API is live), the card and its comment button open the post, and a tag
 * opens its feed.
 */
export function usePostActions() {
  const queryClient = useQueryClient();
  const overrides = useReactionStore((s) => s.overrides);
  const minCounts = useCommentStore((s) => s.minCounts);
  const { mutate } = useReactionMutation();

  const apply = (post: Post) => applyCommentCount(applyReactions(post, overrides), minCounts);

  const toggle = (post: Post, reaction: Reaction) => {
    const store = useReactionStore.getState();
    const active = !isActive(post, reaction, store.overrides);
    store.set(reaction, post.id, active);
    if (reaction === 'like' && active) tapHaptic();
    if (reaction === 'bookmark') {
      if (active)
        addToBookmarks(queryClient, applyReactions(post, useReactionStore.getState().overrides));
      showToast(active ? 'Saved to bookmarks' : 'Removed from bookmarks');
    }
    if (USE_MOCKS.posts || isLocalPost(post.id)) return;
    mutate({ postId: post.id, reaction, active });
  };

  const open = (post: Post, focusComment = false) =>
    router.push({
      pathname: '/post/[id]',
      params: focusComment ? { id: post.id, comment: '1' } : { id: post.id },
    });

  /** Spread onto a PostCard showing `post` (already passed through `apply`). */
  const cardProps = (post: Post) => ({
    onPress: () => open(post),
    onComment: () => open(post, true),
    onLike: () => toggle(post, 'like'),
    onRepost: () => toggle(post, 'repost'),
    onBookmark: () => toggle(post, 'bookmark'),
    onTagPress: openTag,
  });

  return { apply, toggle, cardProps };
}
