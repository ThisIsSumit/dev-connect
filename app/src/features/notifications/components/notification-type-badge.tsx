import { AtSign, Heart, Plus, Repeat2, Star, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { colors, icon, notificationBadge, radii, type ColorToken } from '@/theme';

export type BadgeType = 'like' | 'follow' | 'mention' | 'repost' | 'star';

const BADGES: Record<BadgeType, { icon: LucideIcon; color: ColorToken; filled?: boolean }> = {
  like: { icon: Heart, color: 'like', filled: true },
  mention: { icon: AtSign, color: 'success' },
  repost: { icon: Repeat2, color: 'success' },
  follow: { icon: Plus, color: 'accent' },
  star: { icon: Star, color: 'accent', filled: true },
};

/** Small coloured square with the notification's icon, on the corner of the actor's avatar. */
export function NotificationTypeBadge({
  type,
  backgroundColor,
}: {
  type: BadgeType;
  /** The row's background, so the badge looks cut out of the avatar. */
  backgroundColor: string;
}) {
  const { icon: Icon, color, filled } = BADGES[type];
  return (
    <View style={[styles.ring, { backgroundColor }]}>
      <View style={[styles.badge, { backgroundColor: colors[color] }]}>
        <Icon
          size={filled ? notificationBadge.filledIconSize : notificationBadge.iconSize}
          strokeWidth={icon.strokeWidth}
          color={colors.bg}
          fill={filled ? colors.bg : 'none'}
        />
      </View>
    </View>
  );
}

const OFFSET = -(notificationBadge.ring + notificationBadge.overhang);

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    right: OFFSET,
    bottom: OFFSET,
    padding: notificationBadge.ring,
    borderRadius: radii.cardSm,
  },
  badge: {
    width: notificationBadge.size,
    height: notificationBadge.size,
    borderRadius: radii.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
