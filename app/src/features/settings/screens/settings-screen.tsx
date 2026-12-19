import { router } from 'expo-router';
import { ScrollView, Share, StyleSheet, View } from 'react-native';

import { Button, HeaderBar, QueryState, Screen, ToggleRow } from '@/components/ui';
import { signInMethod, signOut } from '@/lib/auth';
import { confirmAction } from '@/lib/confirm';
import { useAuthStore } from '@/lib/stores/auth';
import { NOTIFICATION_KINDS, type NotificationKind } from '@/lib/stores/notification-settings';
import { spacing } from '@/theme';

import { usePushPermission } from '../../notifications/hooks/use-push-permission';
import { useCurrentUser } from '../../profile/api/profile';
import { useNotificationSettings, useSetNotificationSetting } from '../api/settings';
import { SettingsCard, SettingsRow, SettingsSection } from '../components/settings-group';

const NOTIFICATION_COPY: Readonly<
  Record<NotificationKind, { title: string; description: string }>
> = {
  likes: { title: 'Likes', description: 'When someone likes your post.' },
  comments: { title: 'Comments', description: 'When someone comments on your post.' },
  mentions: { title: 'Mentions', description: 'When someone mentions your @handle.' },
  reposts: { title: 'Reposts', description: 'When someone reposts your post.' },
  follows: { title: 'New followers', description: 'When someone follows you.' },
  jobs: { title: 'Job matches', description: 'Jobs that fit your skills.' },
  messages: { title: 'Messages', description: 'When someone sends you a message.' },
};

const METHOD_LABEL = { password: 'Email and password', github: 'GitHub', none: 'Guest' } as const;

/** Settings: the account, notification switches, sign out and delete account. */
export function SettingsScreen() {
  const me = useCurrentUser().data;
  const email = useAuthStore((s) => s.user?.email);
  const method = signInMethod();
  const notifications = useNotificationSettings();
  const switches = notifications.data;
  const setNotification = useSetNotificationSetting();
  const push = usePushPermission();

  const confirmSignOut = () =>
    confirmAction({ title: 'Sign out of DevConnect?', confirmLabel: 'Sign out' }, () => {
      void signOut();
    });

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <HeaderBar title="Settings" divider />
      <ScrollView contentContainerStyle={styles.content} indicatorStyle="white">
        <SettingsSection title="Account">
          <SettingsCard>
            {email ? <SettingsRow label="Email" value={email} /> : null}
            <SettingsRow label="Signed in with" value={METHOD_LABEL[method]} />
            {me ? <SettingsRow label="Handle" value={`@${me.handle}`} mono /> : null}
            <SettingsRow label="Edit profile" onPress={() => router.push('/edit-profile')} />
            {me ? (
              <SettingsRow
                label="Share profile"
                onPress={() =>
                  void Share.share({ message: `${me.name} (@${me.handle}) on DevConnect` })
                }
              />
            ) : null}
          </SettingsCard>
        </SettingsSection>

        <SettingsSection title="Notifications">
          {push.permission === 'ask' || push.permission === 'blocked' ? (
            <SettingsCard>
              <SettingsRow
                label="Notifications on this phone"
                value="Off"
                onPress={() => void push.turnOn()}
              />
            </SettingsCard>
          ) : null}
          {switches ? (
            <View style={styles.toggles}>
              {NOTIFICATION_KINDS.map((kind) => (
                <ToggleRow
                  key={kind}
                  title={NOTIFICATION_COPY[kind].title}
                  description={NOTIFICATION_COPY[kind].description}
                  value={switches[kind]}
                  onValueChange={(value) => setNotification.mutate({ kind, value })}
                />
              ))}
            </View>
          ) : (
            <QueryState
              status={notifications.status === 'error' ? 'error' : 'pending'}
              error={notifications.error}
              onRetry={() => void notifications.refetch()}
            />
          )}
        </SettingsSection>

        <View style={styles.actions}>
          <Button
            label="Sign out"
            variant="secondary"
            size="lg"
            fullWidth
            onPress={confirmSignOut}
          />
          {method !== 'none' ? (
            <Button
              label="Delete account"
              variant="ghost"
              size="lg"
              fullWidth
              onPress={() => router.push('/settings/delete-account')}
            />
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing[6],
    paddingHorizontal: spacing[4],
    paddingTop: spacing[4],
    paddingBottom: spacing[8],
  },
  toggles: { gap: spacing[2] },
  actions: { gap: spacing[2] },
});
