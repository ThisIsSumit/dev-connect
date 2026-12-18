import {
  AtSign,
  Briefcase,
  Heart,
  MessageCircle,
  Repeat2,
  Star,
  UserPlus,
  type LucideIcon,
} from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { NotificationType } from '@/lib/types';
import { borderWidth, colors, icon, notificationBadge, radii, type ColorToken } from '@/theme';

const BADGES: Record<NotificationType, { icon: LucideIcon; color: ColorToken; filled?: boolean }> =
  {
    like: { icon: Heart, color: 'like', filled: true },
    comment: { icon: MessageCircle, color: 'accent' },
    mention: { icon: AtSign, color: 'accent' },
    repost: { icon: Repeat2, color: 'success' },
    follow: { icon: UserPlus, color: 'accent' },
    star: { icon: Star, color: 'accent', filled: true },
    job: { icon: Briefcase, color: 'success' },
  };

/** Small coloured circle with the notification's icon, overlaid on the actor's avatar. */
export function NotificationTypeBadge({
  type,
  backgroundColor,
}: {
  type: NotificationType;
  /** The row background, so the badge looks cut out of the avatar. */
  backgroundColor: ColorToken;
}) {
  const { icon: Icon, color, filled } = BADGES[type];
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: colors[color], borderColor: colors[backgroundColor] },
      ]}
    >
      <Icon
        size={notificationBadge.iconSize}
        strokeWidth={icon.strokeWidth}
        color={colors.bg}
        fill={filled ? colors.bg : 'none'}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    width: notificationBadge.size,
    height: notificationBadge.size,
    borderRadius: radii.full,
    borderWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
