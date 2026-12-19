import { router, Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';

import { TabBar, type TabKey } from '@/components/ui';
import { useTotalUnreadMessages } from '@/features/messages/api/messages';
import { useCurrentUser } from '@/features/profile/api/profile';
import { colors } from '@/theme';

/** Route file name → TabBar key. The create button isn't a tab; it opens /post/new. */
const ROUTE_TO_TAB: Record<string, TabKey> = {
  index: 'home',
  discover: 'discover',
  messages: 'messages',
  profile: 'profile',
};

/** Connects the presentational TabBar to the router, mirroring the default tab bar's press logic. */
function RouterTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const unreadMessages = useTotalUnreadMessages();
  const me = useCurrentUser().data;
  const focusedRoute = state.routes[state.index];
  const activeTab = (focusedRoute && ROUTE_TO_TAB[focusedRoute.name]) ?? 'home';

  const onTabPress = (tab: TabKey) => {
    const route = state.routes.find((r) => ROUTE_TO_TAB[r.name] === tab);
    if (!route) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (route.key !== focusedRoute?.key && !event.defaultPrevented) {
      navigateToTab(route.key);
    }
  };

  return (
    <TabBar
      activeTab={activeTab}
      onTabPress={onTabPress}
      onCreatePress={() => router.push('/post/new')}
      unreadMessages={unreadMessages}
      profileName={me?.name ?? ''}
      profileAvatarUrl={me?.avatarUrl}
    />
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <RouterTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="discover" />
      <Tabs.Screen name="messages" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
