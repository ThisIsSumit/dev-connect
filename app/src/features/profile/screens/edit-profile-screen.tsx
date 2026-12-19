import { router, usePreventRemove } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import {
  Button,
  Chip,
  FormField,
  HeaderBar,
  IconButton,
  QueryState,
  Screen,
  Text,
  ToggleRow,
} from '@/components/ui';
import { confirmAction } from '@/lib/confirm';
import { type ProfileChanges, profileChangesOf, useProfileEdits } from '@/lib/stores/profile-edits';
import type { User } from '@/lib/types';
import { spacing } from '@/theme';

import { MIN_SKILLS, SKILL_OPTIONS } from '../../onboarding/skills';
import { useCurrentUser, useUpdateProfile } from '../api/profile';
import { PhotosSection } from '../components/photos-section';

// The server's limits (server/src/routes/users.ts).
const NAME_MAX = 50;
const BIO_MAX = 280;
const LOCATION_MAX = 60;
const WEBSITE_MAX = 200;
const SKILL_MAX = 32;
const MAX_SKILLS = 30;

/** A domain with an optional scheme and path: `ada.dev`, `https://github.com/ada`. */
const WEBSITE_PATTERN = /^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?(\/\S*)?$/i;

type Errors = Partial<Record<'name' | 'website' | 'skills', string>>;

function validate(draft: ProfileChanges): Errors {
  const errors: Errors = {};
  if (!draft.name.trim()) errors.name = 'Enter your name.';
  const website = draft.website.trim();
  if (website && !WEBSITE_PATTERN.test(website)) {
    errors.website = 'Enter a web address, like ada.dev.';
  }
  if (draft.skills.length < MIN_SKILLS) {
    errors.skills = `Pick at least ${MIN_SKILLS} skills.`;
  }
  return errors;
}

const sameChanges = (a: ProfileChanges, b: ProfileChanges) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Edit profile: loads the signed-in user, then the form. */
export function EditProfileScreen() {
  const me = useCurrentUser();
  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      {me.data ? (
        <EditProfileForm user={me.data} />
      ) : (
        <>
          <HeaderBar title="Edit profile" />
          <QueryState
            status={me.status === 'error' ? 'error' : 'pending'}
            error={me.error}
            onRetry={() => void me.refetch()}
          />
        </>
      )}
    </Screen>
  );
}

function EditProfileForm({ user }: { user: User }) {
  const update = useUpdateProfile();
  const [initial] = useState(() => profileChangesOf(user));
  // A save that failed comes back here with what was typed, not the saved profile.
  const [draft, setDraft] = useState<ProfileChanges>(
    () => useProfileEdits.getState().failed?.changes ?? initial,
  );
  // The form now holds the failed edit, so the Profile tab's banner can go.
  useEffect(() => useProfileEdits.getState().dismissFailure(), []);
  const [submitted, setSubmitted] = useState(false);
  const [newSkill, setNewSkill] = useState('');
  const [skillError, setSkillError] = useState<string>();

  const errors = submitted ? validate(draft) : {};
  const dirty = !sameChanges(draft, initial);
  const set = <K extends keyof ProfileChanges>(key: K, value: ProfileChanges[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  // Swipe back, the Android back button and the header's back all ask before dropping edits.
  const allowLeaving = usePreventRemove(dirty, ({ repeat }) =>
    confirmAction(
      { title: 'Discard changes?', confirmLabel: 'Discard', destructive: true },
      repeat,
    ),
  );

  const save = () => {
    setSubmitted(true);
    if (Object.keys(validate(draft)).length > 0) return;
    if (dirty) update.mutate(draft);
    // Optimistic: the profile already shows the edit; a failure brings it back to the Profile tab.
    allowLeaving();
    router.back();
  };

  // The current skills first (they may not be in the list), then the rest of the options.
  const skillOptions = [
    ...initial.skills,
    ...draft.skills.filter((s) => !initial.skills.includes(s)),
    ...SKILL_OPTIONS.filter(
      (o) => ![...initial.skills, ...draft.skills].some((s) => s.toLowerCase() === o.toLowerCase()),
    ),
  ];
  const toggleSkill = (skill: string) =>
    set(
      'skills',
      draft.skills.includes(skill)
        ? draft.skills.filter((s) => s !== skill)
        : [...draft.skills, skill],
    );
  const addSkill = () => {
    const skill = newSkill.trim();
    if (!skill) return;
    if (draft.skills.length >= MAX_SKILLS) {
      setSkillError(`You can list up to ${MAX_SKILLS} skills.`);
      return;
    }
    const existing = skillOptions.find((s) => s.toLowerCase() === skill.toLowerCase());
    if (!existing || !draft.skills.includes(existing)) {
      set('skills', [...draft.skills, existing ?? skill]);
    }
    setNewSkill('');
    setSkillError(undefined);
  };

  return (
    <>
      <HeaderBar
        title="Edit profile"
        divider
        right={<Button label="Save" size="sm" onPress={save} />}
      />
      <KeyboardAwareScrollView
        bottomOffset={spacing[6]}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <PhotosSection user={user} />
        <FormField
          label="Name"
          value={draft.name}
          onChangeText={(v) => set('name', v)}
          error={errors.name}
          maxLength={NAME_MAX}
          autoComplete="name"
          textContentType="name"
          autoCapitalize="words"
        />
        <FormField
          label="Bio"
          value={draft.bio}
          onChangeText={(v) => set('bio', v)}
          hint={`${draft.bio.length}/${BIO_MAX}`}
          placeholder="What you build, and what you're into."
          maxLength={BIO_MAX}
          multiline
        />
        <FormField
          label="Location"
          value={draft.location}
          onChangeText={(v) => set('location', v)}
          placeholder="Berlin, Germany"
          maxLength={LOCATION_MAX}
          textContentType="addressCityAndState"
        />
        <FormField
          label="Website"
          value={draft.website}
          onChangeText={(v) => set('website', v)}
          error={errors.website}
          placeholder="ada.dev"
          maxLength={WEBSITE_MAX}
          keyboardType="url"
          textContentType="URL"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
        />

        <View style={styles.section}>
          <Text variant="labelSm" color="textSoft">
            Skills
          </Text>
          <Text
            variant="small"
            color={errors.skills ? 'danger' : 'muted'}
            role={errors.skills ? 'alert' : undefined}
          >
            {errors.skills ?? `Pick at least ${MIN_SKILLS}. ${draft.skills.length} selected.`}
          </Text>
          <View style={styles.chips} accessibilityRole="list">
            {skillOptions.map((skill) => (
              <Chip
                key={skill}
                variant="filter"
                label={skill}
                selected={draft.skills.includes(skill)}
                onPress={() => toggleSkill(skill)}
              />
            ))}
          </View>
          <FormField
            label="Add a skill"
            value={newSkill}
            onChangeText={(v) => {
              setNewSkill(v);
              setSkillError(undefined);
            }}
            onSubmitEditing={addSkill}
            error={skillError}
            placeholder="e.g. Elixir"
            maxLength={SKILL_MAX}
            autoCorrect={false}
            returnKeyType="done"
            submitBehavior="submit"
            accessory={
              <IconButton
                icon={Plus}
                iconSize="sm"
                accessibilityLabel="Add skill"
                disabled={!newSkill.trim()}
                onPress={addSkill}
              />
            }
          />
        </View>

        <ToggleRow
          title="Open to work"
          description="Show an Open to work badge on your profile and get job matches."
          value={draft.openToWork}
          onValueChange={(v) => set('openToWork', v)}
        />
      </KeyboardAwareScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing[4],
    paddingHorizontal: spacing[4],
    paddingTop: spacing[4],
    paddingBottom: spacing[8],
  },
  section: { gap: spacing[1.5] },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
    marginTop: spacing[1.5],
    marginBottom: spacing[2],
  },
});
