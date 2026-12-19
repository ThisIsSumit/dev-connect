import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, Button, HeaderBar, Screen, Text } from '@/components/ui';
import { ApiError, errorMessage } from '@/lib/api';
import { confirmAction } from '@/lib/confirm';
import type { Upload } from '@/lib/storage';
import { colors, feed, postComposer, spacing, typography } from '@/theme';

import { useCurrentUser } from '../../profile/api/profile';
import {
  discardImageUpload,
  newLocalPostId,
  startImageUpload,
  useCreatePost,
  useRepoLookup,
} from '../api/posts';
import { CodeEditor } from '../components/code-editor';
import { ComposerToolbar } from '../components/composer-toolbar';
import { ImageAttachment } from '../components/image-attachment';
import { RepoAttachment } from '../components/repo-attachment';
import { TagEditor } from '../components/tag-editor';
import {
  type DraftAttachment,
  draftProblem,
  EMPTY_DRAFT,
  isDraftEmpty,
  parseRepoInput,
  POST_MAX_LENGTH,
  type PostDraft,
} from '../draft';
import { useFailedPost } from '../draft-store';
import { pickPostImage } from '../image';
import { DEFAULT_LANGUAGE } from '../languages';

type ImageDraft = Extract<DraftAttachment, { type: 'image' }>;
type RepoDraft = Extract<DraftAttachment, { type: 'repo' }>;

const newCodeBlock = (): DraftAttachment => ({
  type: 'code',
  language: DEFAULT_LANGUAGE,
  filename: '',
  code: '',
});

/** The composer opens on a post that failed to send, or empty (with a code block from `?attach=code`). */
function initialDraft(attach: string | undefined): PostDraft {
  const failed = useFailedPost.getState().failed?.draft;
  if (failed) return failed;
  return attach === 'code' ? { ...EMPTY_DRAFT, attachment: newCodeBlock() } : EMPTY_DRAFT;
}

/** New post: a full-screen modal. Posting is optimistic, so it closes straight away. */
export function NewPostScreen() {
  const { attach } = useLocalSearchParams<{ attach?: string }>();
  const me = useCurrentUser().data;
  const createPost = useCreatePost();
  const lookupRepo = useRepoLookup();
  const insets = useSafeAreaInsets();

  const [draft, setDraft] = useState<PostDraft>(() => initialDraft(attach));
  const [showTags, setShowTags] = useState(() => draft.tags.length > 0);
  const [notice, setNotice] = useState<string>();
  const tagInput = useRef<ComponentRef<typeof TextInput>>(null);

  // The composer holds the failed post now, so the feed's banner can go.
  useEffect(() => useFailedPost.getState().clear(), []);

  // Async work (uploads, repo lookups) applies its result only if the draft still has the same
  // attachment: removing or replacing it bumps the generation.
  const generation = useRef(0);
  const upload = useRef<Upload | null>(null);

  const setAttachment = (update: (current: DraftAttachment | null) => DraftAttachment | null) =>
    setDraft((d) => ({ ...d, attachment: update(d.attachment) }));

  /** Drops the attachment, cancelling or deleting an upload. */
  const dropAttachment = (attachment: DraftAttachment | null) => {
    generation.current += 1;
    upload.current?.cancel();
    upload.current = null;
    if (attachment?.type === 'image' && attachment.upload.status === 'done') {
      discardImageUpload(attachment.upload.path);
    }
  };

  const removeAttachment = () => {
    dropAttachment(draft.attachment);
    setAttachment(() => null);
    setNotice(undefined);
  };

  // ── Image ──

  const uploadImage = (localUri: string) => {
    const mine = ++generation.current;
    const onProgress = (progress: number) => {
      if (generation.current !== mine) return;
      setAttachment((a) =>
        a?.type === 'image' && a.upload.status === 'uploading'
          ? { ...a, upload: { status: 'uploading', progress } }
          : a,
      );
    };
    const task = startImageUpload(localUri, onProgress);
    upload.current = task;
    task.done.then(
      ({ url, path }) => {
        if (generation.current !== mine) {
          // Removed while it finished: don't leave the file behind.
          discardImageUpload(path);
          return;
        }
        upload.current = null;
        setAttachment((a) =>
          a?.type === 'image' ? { ...a, upload: { status: 'done', url, path } } : a,
        );
      },
      (error: unknown) => {
        if (generation.current !== mine) return;
        upload.current = null;
        setAttachment((a) =>
          a?.type === 'image'
            ? { ...a, upload: { status: 'error', message: errorMessage(error) } }
            : a,
        );
      },
    );
  };

  const attachImage = async () => {
    setNotice(undefined);
    try {
      const picked = await pickPostImage();
      if (!picked) return;
      const image: ImageDraft = {
        type: 'image',
        localUri: picked.uri,
        width: picked.width,
        height: picked.height,
        alt: '',
        upload: { status: 'uploading', progress: 0 },
      };
      setAttachment(() => image);
      uploadImage(picked.uri);
    } catch (error) {
      setNotice(`Couldn't open that image. ${errorMessage(error)}`);
    }
  };

  // ── Repo ──

  const findRepo = async (repoDraft: RepoDraft) => {
    const parsed = parseRepoInput(repoDraft.input);
    const setLookup = (lookup: RepoDraft['lookup']) =>
      setAttachment((a) => (a?.type === 'repo' ? { ...a, lookup } : a));
    if (!parsed) {
      setLookup({ status: 'error', message: 'Enter owner/repo or a github.com link.' });
      return;
    }
    const mine = ++generation.current;
    setLookup({ status: 'loading' });
    try {
      const repo = await lookupRepo(parsed.owner, parsed.name);
      if (generation.current === mine) setLookup({ status: 'done', repo });
    } catch (error) {
      if (generation.current !== mine) return;
      const message =
        error instanceof ApiError && error.code === 'REPO_NOT_FOUND'
          ? `No public repository at ${parsed.owner}/${parsed.name}.`
          : errorMessage(error);
      setLookup({ status: 'error', message });
    }
  };

  // ── Leaving ──

  // Closing, swiping down and Android back all ask before dropping what was written. (The
  // callback is read at the time of leaving, so it sees the current draft.)
  const allowLeaving = usePreventRemove(!isDraftEmpty(draft), ({ repeat }) =>
    confirmAction(
      { title: 'Discard this post?', confirmLabel: 'Discard', destructive: true },
      () => {
        dropAttachment(draft.attachment);
        repeat();
      },
    ),
  );

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const problem = draftProblem(draft);
  const post = () => {
    if (problem || !me) return;
    createPost.mutate({ draft, author: me, tempId: newLocalPostId() });
    allowLeaving();
    close();
  };

  const attachment = draft.attachment;

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <HeaderBar
        dismiss="close"
        onBack={close}
        title="New post"
        divider
        right={
          <Button
            label="Post"
            size="sm"
            disabled={problem !== null || !me}
            accessibilityHint={problem ?? undefined}
            onPress={post}
          />
        }
      />

      <KeyboardAwareScrollView
        bottomOffset={postComposer.toolbarHeight + spacing[4]}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <View style={styles.row}>
          {me ? <Avatar name={me.name} uri={me.avatarUrl} size={postComposer.avatarSize} /> : null}
          <TextInput
            value={draft.body}
            onChangeText={(body) => setDraft((d) => ({ ...d, body }))}
            placeholder="Share what you shipped today..."
            accessibilityLabel="Post text"
            placeholderTextColor={colors.muted}
            selectionColor={colors.accent}
            cursorColor={colors.accent}
            keyboardAppearance="dark"
            multiline
            autoFocus
            maxLength={POST_MAX_LENGTH}
            textAlignVertical="top"
            style={styles.body}
          />
        </View>

        {attachment ? (
          <View style={styles.attachment}>
            {attachment.type === 'code' ? (
              <CodeEditor
                language={attachment.language}
                filename={attachment.filename}
                code={attachment.code}
                onChange={(changes) =>
                  setAttachment((a) => (a?.type === 'code' ? { ...a, ...changes } : a))
                }
                onRemove={removeAttachment}
              />
            ) : attachment.type === 'image' ? (
              <ImageAttachment
                uri={attachment.localUri}
                aspectRatio={attachment.width / attachment.height}
                alt={attachment.alt}
                upload={attachment.upload}
                onChangeAlt={(alt) =>
                  setAttachment((a) => (a?.type === 'image' ? { ...a, alt } : a))
                }
                onRetry={() => {
                  setAttachment((a) =>
                    a?.type === 'image'
                      ? { ...a, upload: { status: 'uploading', progress: 0 } }
                      : a,
                  );
                  uploadImage(attachment.localUri);
                }}
                onRemove={removeAttachment}
              />
            ) : (
              <RepoAttachment
                input={attachment.input}
                lookup={attachment.lookup}
                onChangeInput={(input) => {
                  generation.current += 1;
                  setAttachment((a) =>
                    a?.type === 'repo' ? { ...a, input, lookup: { status: 'idle' } } : a,
                  );
                }}
                onSubmit={() => void findRepo(attachment)}
                onRemove={removeAttachment}
              />
            )}
          </View>
        ) : null}

        {showTags || draft.tags.length > 0 ? (
          <View style={styles.attachment}>
            <TagEditor
              tags={draft.tags}
              onChange={(tags) => setDraft((d) => ({ ...d, tags }))}
              inputRef={tagInput}
            />
          </View>
        ) : null}

        {notice ? (
          <Text variant="small" color="danger" role="alert" style={styles.attachment}>
            {notice}
          </Text>
        ) : null}
      </KeyboardAwareScrollView>

      <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom }}>
        <ComposerToolbar
          attachment={attachment?.type ?? null}
          length={draft.body.length}
          onCode={() => {
            if (!attachment) setAttachment(newCodeBlock);
          }}
          onImage={() => {
            if (!attachment) void attachImage();
          }}
          onRepo={() => {
            if (!attachment)
              setAttachment(() => ({ type: 'repo', input: '', lookup: { status: 'idle' } }));
          }}
          onTags={() => {
            setShowTags(true);
            // Focus once the field has mounted.
            setTimeout(() => tagInput.current?.focus(), 0);
          }}
        />
      </KeyboardStickyView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing[4],
    paddingTop: spacing[4],
    paddingBottom: spacing[6],
    gap: spacing[4],
  },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: feed.avatarGap },
  body: {
    flex: 1,
    minHeight: postComposer.avatarSize,
    padding: 0,
    paddingTop: spacing[2],
    color: colors.text,
    fontFamily: typography.body.fontFamily,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
    outlineWidth: 0,
    outlineStyle: 'solid',
  },
  // Attachments and tags line up with the text, not the avatar.
  attachment: { marginLeft: postComposer.avatarSize + feed.avatarGap },
});
