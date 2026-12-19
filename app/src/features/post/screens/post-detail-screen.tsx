import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import { StyleSheet, type TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';

import {
  Divider,
  HeaderBar,
  InputBar,
  PostCard,
  PostCardSkeleton,
  QueryState,
  Screen,
  Text,
} from '@/components/ui';
import { flattenPages, isApiError } from '@/lib/api';
import { useCommentStore } from '@/lib/stores/comments';
import type { Comment, Post } from '@/lib/types';
import { spacing } from '@/theme';

import { InlineError } from '../../feed/components/inline-error';
import { useCurrentUser } from '../../profile/api/profile';
import { newPendingCommentId, useAddComment, useComments, usePost } from '../api/engagement';
import { CommentRow } from '../components/comment-row';
import { usePostActions, withCurrentAuthor } from '../hooks/use-post-actions';

/** The API's limit (server/src/routes/posts.ts). */
export const COMMENT_MAX_LENGTH = 500;

type Row = { comment: Comment; sending: boolean };
const NO_COMMENTS: readonly Comment[] = [];

/** /post/[id]: the post, its comments oldest first, and a reply box above the keyboard. */
export function PostDetailScreen() {
  const { id, comment } = useLocalSearchParams<{ id: string; comment?: string }>();
  const query = usePost(id);
  const gone = query.post === null || (isApiError(query.error) && query.error.status === 404);

  if (query.post && !gone) {
    return <Thread post={query.post} focusComment={comment === '1'} />;
  }
  return (
    <Screen>
      <HeaderBar title="Post" divider />
      {gone ? (
        <Text variant="body" color="muted" align="center" style={styles.message}>
          This post no longer exists.
        </Text>
      ) : query.status === 'error' ? (
        <QueryState status="error" error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <View accessibilityRole="progressbar" accessibilityLabel="Loading post">
          <PostCardSkeleton />
        </View>
      )}
    </Screen>
  );
}

function Thread({ post: loaded, focusComment }: { post: Post; focusComment: boolean }) {
  const { apply, cardProps } = usePostActions();
  const post = apply(loaded);
  const comments = useComments(post.id);
  const sending = useCommentStore((s) => s.sending[post.id]) ?? NO_COMMENTS;
  const me = useCurrentUser().data;
  const { mutate: addComment } = useAddComment();
  const [draft, setDraft] = useState('');
  const listRef = useRef<FlashListRef<Row>>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  // A comment sent from here can come back on a later page too: show it once.
  const seen = new Set<string>();
  const rows: Row[] = [];
  for (const c of flattenPages(comments.data)) {
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    rows.push({ comment: withCurrentAuthor(c, me), sending: false });
  }
  for (const c of sending) rows.push({ comment: withCurrentAuthor(c, me), sending: true });

  const body = draft.trim();
  const canSend = Boolean(me) && body.length > 0;
  const openAuthor = (handle: string) =>
    router.push({ pathname: '/user/[handle]', params: { handle } });

  const submit = () => {
    if (!me || !canSend) return;
    const pending: Comment = {
      id: newPendingCommentId(),
      postId: post.id,
      author: me,
      body,
      createdAt: new Date().toISOString(),
    };
    setDraft('');
    addComment(
      { post, pending },
      // Give the text back, unless they've started another comment meanwhile.
      { onError: () => setDraft((current) => current || pending.body) },
    );
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  };

  return (
    <Screen edges={['top', 'left', 'right']}>
      <HeaderBar title="Post" divider />
      <KeyboardAvoidingView behavior="padding" automaticOffset style={styles.fill}>
        <FlashList
          ref={listRef}
          data={rows}
          keyExtractor={(row) => row.comment.id}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <>
              <PostCard
                post={post}
                {...cardProps(post)}
                onPress={undefined}
                onComment={() => inputRef.current?.focus()}
                onAuthorPress={() => openAuthor(post.author.handle)}
              />
              <Divider />
            </>
          }
          renderItem={({ item }) => (
            <CommentRow
              comment={item.comment}
              sending={item.sending}
              onAuthorPress={() => openAuthor(item.comment.author.handle)}
            />
          )}
          ItemSeparatorComponent={Divider}
          ListEmptyComponent={
            comments.status === 'pending' ? (
              <QueryState status="pending" error={null} />
            ) : comments.status === 'error' ? (
              <QueryState
                status="error"
                error={comments.error}
                onRetry={() => void comments.refetch()}
              />
            ) : (
              <Text variant="body" color="muted" align="center" style={styles.message}>
                No comments yet. Start the conversation.
              </Text>
            )
          }
          ListFooterComponent={
            comments.isFetchingNextPage ? (
              <QueryState status="pending" error={null} />
            ) : comments.isFetchNextPageError ? (
              <InlineError
                message="Couldn't load more comments."
                onRetry={() => void comments.fetchNextPage()}
              />
            ) : null
          }
          onEndReached={() => {
            if (
              comments.hasNextPage &&
              !comments.isFetchingNextPage &&
              !comments.isFetchNextPageError
            ) {
              void comments.fetchNextPage();
            }
          }}
          contentContainerStyle={styles.list}
        />
        <InputBar
          inputRef={inputRef}
          value={draft}
          onChangeText={setDraft}
          onSend={submit}
          canSend={canSend}
          placeholder={`Reply to @${post.author.handle}`}
          accessibilityLabel="Comment"
          sendLabel="Post comment"
          maxLength={COMMENT_MAX_LENGTH}
          autoFocus={focusComment}
        />
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingBottom: spacing[4] },
  message: { paddingVertical: spacing[12], paddingHorizontal: spacing[6] },
});
