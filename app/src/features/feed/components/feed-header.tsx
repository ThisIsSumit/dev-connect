import { router } from 'expo-router';
import { Bell, Search } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { IconButton, Text } from '@/components/ui';
import { header, spacing } from '@/theme';

export type FeedHeaderProps = {
  hasUnreadNotifications: boolean;
};

/** "devconnect" wordmark on the left; search and notifications on the right. */
export function FeedHeader({ hasUnreadNotifications }: FeedHeaderProps) {
  return (
    <View style={styles.root}>
      <Text variant="wordmark" accessibilityRole="header" accessibilityLabel="DevConnect">
        dev
        <Text variant="wordmark" color="accent">
          connect
        </Text>
      </Text>
      <View style={styles.actions}>
        <IconButton
          icon={Search}
          color="textSoft"
          accessibilityLabel="Search"
          onPress={() => router.push('/discover')}
        />
        <IconButton
          icon={Bell}
          color="textSoft"
          accessibilityLabel={hasUnreadNotifications ? 'Notifications, unread' : 'Notifications'}
          badge={hasUnreadNotifications ? 'dot' : undefined}
          onPress={() => router.push('/notifications')}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    height: header.height,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing[4],
    // The bell's 44px button ends 12 from the edge, putting the icon where design/feed.png has it.
    paddingRight: spacing[3],
  },
  actions: { flexDirection: 'row', gap: spacing[1] },
});
