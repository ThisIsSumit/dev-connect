import { Compass, House, MessageSquare, Plus, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { borderWidth, colors, icon, opacity, tabBar, touchTarget } from '@/theme';

import { Avatar } from './avatar';
import { IconButton } from './icon-button';

export type TabKey = 'home' | 'discover' | 'messages' | 'profile';

export type TabBarProps = {
  activeTab: TabKey;
  onTabPress: (tab: TabKey) => void;
  onCreatePress: () => void;
  /** Unread messages; shown as a count badge when above 0. */
  unreadMessages?: number;
  /** Signed-in user, for the profile tab's avatar. */
  profileName: string;
  profileAvatarUrl?: string;
  style?: StyleProp<ViewStyle>;
};

type IconTab = {
  key: Exclude<TabKey, 'profile'>;
  icon: LucideIcon;
  label: string;
  /** Fill the icon when active (the design's solid home). */
  fillWhenActive?: boolean;
};

const HOME: IconTab = { key: 'home', icon: House, label: 'Home', fillWhenActive: true };
const DISCOVER: IconTab = { key: 'discover', icon: Compass, label: 'Discover' };
const MESSAGES: IconTab = { key: 'messages', icon: MessageSquare, label: 'Messages' };

/**
 * Bottom tab bar: home, discover, create, messages, profile, with a top divider.
 * Presentational: wire it to Expo Router's Tabs through the `tabBar` prop.
 */
export function TabBar({
  activeTab,
  onTabPress,
  onCreatePress,
  unreadMessages = 0,
  profileName,
  profileAvatarUrl,
  style,
}: TabBarProps) {
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, tabBar.minBottom);

  const renderIconTab = (tab: IconTab, badge?: number) => {
    const active = activeTab === tab.key;
    return (
      <View style={styles.slot}>
        <IconButton
          icon={tab.icon}
          iconSize="nav"
          accessibilityLabel={tab.label}
          accessibilityRole="tab"
          active={active}
          filled={active && tab.fillWhenActive}
          badge={badge}
          onPress={() => onTabPress(tab.key)}
        />
      </View>
    );
  };

  return (
    <View accessibilityRole="tablist" style={[styles.root, { paddingBottom: bottom }, style]}>
      <View style={styles.row}>
        {renderIconTab(HOME)}
        {renderIconTab(DISCOVER)}
        <View style={styles.slot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create post"
            hitSlop={(touchTarget - tabBar.createButton.height) / 2}
            onPress={onCreatePress}
            style={({ pressed }) => [styles.create, pressed && { opacity: opacity.pressed }]}
          >
            <Plus size={icon.size.nav} strokeWidth={icon.strokeWidth} color={colors.bg} />
          </Pressable>
        </View>
        {renderIconTab(MESSAGES, unreadMessages)}
        <View style={styles.slot}>
          <Pressable
            accessibilityRole="tab"
            accessibilityLabel="Profile"
            accessibilityState={{ selected: activeTab === 'profile' }}
            onPress={() => onTabPress('profile')}
            style={({ pressed }) => [styles.profile, pressed && { opacity: opacity.pressed }]}
          >
            <Avatar
              name={profileName}
              uri={profileAvatarUrl}
              size={tabBar.avatarSize}
              ring={activeTab === 'profile'}
              ringColor="accent"
              ringWidth={tabBar.activeRing.width}
              ringGap={tabBar.activeRing.gap}
            />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingTop: tabBar.paddingTop,
    paddingHorizontal: tabBar.paddingHorizontal,
    borderTopWidth: borderWidth,
    borderTopColor: colors.divider,
    backgroundColor: colors.bg,
  },
  row: {
    height: tabBar.contentHeight,
    flexDirection: 'row',
    alignItems: 'center',
  },
  slot: {
    flex: 1,
    height: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  create: {
    width: tabBar.createButton.width,
    height: tabBar.createButton.height,
    borderRadius: tabBar.createButton.radius,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profile: {
    width: touchTarget,
    height: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
