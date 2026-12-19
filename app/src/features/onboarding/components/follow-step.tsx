import { FlashList } from '@shopify/flash-list';
import { StyleSheet, View } from 'react-native';

import { Button, ListRow, QueryState, Text, ToggleRow } from '@/components/ui';
import type { FollowSuggestion } from '@/lib/types';
import { spacing } from '@/theme';

import { TextLink } from '../../auth/components/text-link';
import { StepHeading } from './onboarding-layout';

export type FollowStepProps = {
  openToWork: boolean;
  onOpenToWorkChange: (value: boolean) => void;
  suggestions: {
    data: readonly FollowSuggestion[] | undefined;
    status: 'pending' | 'error' | 'success';
    error: unknown;
    retry: () => void;
  };
  /** User ids chosen so far. Nothing is followed until Finish. */
  following: ReadonlySet<string>;
  onToggleFollow: (userId: string) => void;
  onFollowAll: () => void;
};

/** Step 3: Open to work, and developers to follow (sent with the profile on Finish). */
export function FollowStep({
  openToWork,
  onOpenToWorkChange,
  suggestions,
  following,
  onToggleFollow,
  onFollowAll,
}: FollowStepProps) {
  const items = suggestions.data ?? [];
  const allFollowed = items.length > 0 && items.every((s) => following.has(s.user.id));

  const header = (
    <View style={styles.header}>
      <StepHeading
        title="Almost there"
        subtitle="Let teams know you're looking, and follow a few people to fill your feed."
      />
      <View style={styles.toggle}>
        <ToggleRow
          title="Open to work"
          description="Show an Open to work badge on your profile and get job matches."
          value={openToWork}
          onValueChange={onOpenToWorkChange}
        />
      </View>
      <View style={styles.sectionHeader}>
        <Text variant="sectionTitle" accessibilityRole="header">
          Suggested for you
        </Text>
        {items.length > 1 && !allFollowed ? (
          <TextLink label="Follow all" onPress={onFollowAll} />
        ) : null}
      </View>
    </View>
  );

  const empty =
    suggestions.status === 'success' ? (
      <Text variant="caption" color="muted" style={styles.empty}>
        No suggestions yet. You can find people on Discover.
      </Text>
    ) : (
      <QueryState
        status={suggestions.status}
        error={suggestions.error}
        onRetry={suggestions.retry}
      />
    );

  return (
    <FlashList
      data={items}
      keyExtractor={(s) => s.user.id}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      contentContainerStyle={styles.list}
      renderItem={({ item }) => {
        const { user } = item;
        const followed = following.has(user.id);
        return (
          <ListRow
            avatar={{ name: user.name, uri: user.avatarUrl }}
            avatarSize={44}
            title={user.name}
            titleVariant="rowTitle"
            handle={user.handle}
            subtitle={item.reason}
            subtitleLines={2}
            right={
              <Button
                label={followed ? 'Following' : 'Follow'}
                variant={followed ? 'outline' : 'primary'}
                size="sm"
                accessibilityLabel={followed ? `Unfollow ${user.name}` : `Follow ${user.name}`}
                accessibilityState={{ selected: followed }}
                onPress={() => onToggleFollow(user.id)}
              />
            }
          />
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: spacing[4] },
  header: { paddingHorizontal: spacing[4], paddingTop: spacing[2] },
  toggle: { marginTop: spacing[6] },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing[7],
    marginBottom: spacing[1],
  },
  empty: { paddingHorizontal: spacing[4], paddingVertical: spacing[4] },
});
