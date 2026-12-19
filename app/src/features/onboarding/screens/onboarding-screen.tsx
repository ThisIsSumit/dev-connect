import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, TextInput } from 'react-native';

import { Button, Text } from '@/components/ui';
import { errorMessage, isApiError } from '@/lib/api';
import { signOut } from '@/lib/auth';
import { askForPush } from '@/lib/push';
import { useAuthUser } from '@/lib/stores/auth';

import { TextLink } from '../../auth/components/text-link';
import { FormError } from '../../auth/components/form-error';
import { validateName } from '../../auth/validation';
import {
  HANDLE_CONFLICTS,
  useCreateProfile,
  useHandleAvailability,
  useOnboardingSuggestions,
} from '../api/onboarding';
import { FollowStep } from '../components/follow-step';
import { OnboardingLayout } from '../components/onboarding-layout';
import { ProfileStep } from '../components/profile-step';
import { SkillsStep } from '../components/skills-step';
import { normalizeHandleInput, suggestHandle, validateHandle } from '../handle';
import { MIN_SKILLS } from '../skills';

const STEP_COUNT = 3;
type InputRef = ComponentRef<typeof TextInput>;

/**
 * After the first sign-in: 1) handle and name, 2) skills, 3) Open to work and people to follow.
 * Finish sends everything as POST /users/me; the new profile then satisfies the root layout's
 * guard and the router moves on to the Feed. Nothing is saved before Finish.
 */
export function OnboardingScreen() {
  const account = useAuthUser();
  const [step, setStep] = useState(0);

  // Step 1. Until edited, the fields follow the account, whose name may arrive a moment after
  // sign-up (Firebase sets it in a second call).
  const [handleInput, setHandleInput] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState<string | null>(null);
  const handle = handleInput ?? suggestHandle(account?.displayName ?? null, account?.email ?? null);
  const name = nameInput ?? account?.displayName ?? '';
  const [touched, setTouched] = useState({ handle: false, name: false });
  const [submitted, setSubmitted] = useState(false);
  const [handleTakenError, setHandleTakenError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const availability = useHandleAvailability(handle);
  const handleRef = useRef<InputRef>(null);
  const nameRef = useRef<InputRef>(null);

  // Steps 2 and 3.
  const [skills, setSkills] = useState<readonly string[]>([]);
  const [openToWork, setOpenToWork] = useState(false);
  const [following, setFollowing] = useState<ReadonlySet<string>>(new Set());
  const suggestions = useOnboardingSuggestions(skills, step === 2);
  const createProfile = useCreateProfile();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleError =
    validateHandle(handle, { final: touched.handle || submitted }) ?? handleTakenError ?? undefined;
  const nameError = touched.name || submitted ? validateName(name) : undefined;

  const back = step > 0 ? () => setStep(step - 1) : undefined;

  // Android's back button steps back through onboarding before leaving the app.
  useEffect(() => {
    if (step === 0) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setStep((s) => Math.max(0, s - 1));
      return true;
    });
    return () => sub.remove();
  }, [step]);

  const continueFromProfile = async () => {
    setSubmitted(true);
    if (validateHandle(handle, { final: true }) || handleTakenError) {
      handleRef.current?.focus();
      return;
    }
    if (validateName(name)) {
      nameRef.current?.focus();
      return;
    }
    setConfirming(true);
    const result = await availability.confirm(handle);
    setConfirming(false);
    // Taken: the field already says so. A failed check doesn't block: Finish has the final word.
    if (result && !result.available) {
      handleRef.current?.focus();
      return;
    }
    setStep(1);
  };

  const toggleSkill = (skill: string) =>
    setSkills((current) =>
      current.includes(skill) ? current.filter((s) => s !== skill) : [...current, skill],
    );

  const toggleFollow = (userId: string) =>
    setFollowing((current) => {
      const next = new Set(current);
      if (!next.delete(userId)) next.add(userId);
      return next;
    });

  const finish = async () => {
    setSubmitError(null);
    const follow = (suggestions.data ?? [])
      .filter((s) => following.has(s.user.id))
      .map((s) => s.user);
    try {
      await createProfile.mutateAsync({ handle, name: name.trim(), skills, openToWork, follow });
      // The guards have already swapped this screen for the Feed; this moves the URL along too.
      router.replace('/');
      // Now that there's something to be told about, rather than when the app first opens.
      void askForPush();
    } catch (error) {
      if (isApiError(error) && HANDLE_CONFLICTS.has(error.code)) {
        setHandleTakenError(error.message);
        setStep(0);
      } else if (!(isApiError(error) && error.code === 'PROFILE_EXISTS')) {
        setSubmitError(errorMessage(error));
      }
    }
  };

  const remainingSkills = Math.max(0, MIN_SKILLS - skills.length);

  return (
    <OnboardingLayout
      step={step}
      stepCount={STEP_COUNT}
      onBack={back}
      right={step === 0 ? <TextLink label="Sign out" onPress={() => void signOut()} /> : null}
      footer={
        step === 0 ? (
          <Button
            label="Continue"
            size="lg"
            fullWidth
            loading={confirming}
            onPress={() => void continueFromProfile()}
          />
        ) : step === 1 ? (
          <>
            <Text variant="caption" color="muted" align="center" accessibilityLiveRegion="polite">
              {remainingSkills > 0 ? `Pick ${remainingSkills} more` : `${skills.length} selected`}
            </Text>
            <Button
              label="Continue"
              size="lg"
              fullWidth
              disabled={remainingSkills > 0}
              onPress={() => setStep(2)}
            />
          </>
        ) : (
          <>
            <FormError message={submitError} />
            <Button
              label="Finish"
              size="lg"
              fullWidth
              loading={createProfile.isPending}
              onPress={() => void finish()}
            />
          </>
        )
      }
    >
      {step === 0 ? (
        <ProfileStep
          handle={handle}
          name={name}
          handleError={handleError}
          nameError={nameError}
          availability={availability.state}
          handleRef={handleRef}
          nameRef={nameRef}
          onChangeHandle={(text) => {
            setHandleInput(normalizeHandleInput(text));
            setHandleTakenError(null);
          }}
          onChangeName={setNameInput}
          onBlurHandle={() => setTouched((t) => ({ ...t, handle: true }))}
          onBlurName={() => setTouched((t) => ({ ...t, name: true }))}
          onSubmit={() => void continueFromProfile()}
        />
      ) : step === 1 ? (
        <SkillsStep selected={skills} onToggle={toggleSkill} />
      ) : (
        <FollowStep
          openToWork={openToWork}
          onOpenToWorkChange={setOpenToWork}
          suggestions={{
            data: suggestions.data,
            status: suggestions.status,
            error: suggestions.error,
            retry: () => void suggestions.refetch(),
          }}
          following={following}
          onToggleFollow={toggleFollow}
          onFollowAll={() => setFollowing(new Set((suggestions.data ?? []).map((s) => s.user.id)))}
        />
      )}
    </OnboardingLayout>
  );
}
