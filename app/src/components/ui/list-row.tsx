import type { ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type AccessibilityActionInfo,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors, feed, opacity, spacing, type AvatarSize, type ColorToken } from '@/theme';

import { Avatar } from './avatar';
import { Text } from './text';

export type ListRowProps = {
  avatar: { name: string; uri?: string; online?: boolean };
  /** Defaults to 40. Discover uses 44. */
  avatarSize?: AvatarSize;
  title: string;
  /** `name` (14) by default; `rowTitle` (15) on Discover. */
  titleVariant?: 'name' | 'rowTitle';
  /** Rendered in mono, with the leading @. */
  handle?: string;
  /** Shown after the handle, e.g. "Rust · Berlin" or "2h". */
  subtitle?: string;
  /** Right-side slot: a Button, IconButton, timestamp, etc. */
  right?: ReactNode;
  /** Overlaid on the avatar's bottom-right corner, e.g. a notification type badge. */
  avatarBadge?: ReactNode;
  /** Surface background, for unread rows. */
  highlighted?: boolean;
  /** Subtitle colour; `text` makes unread previews stand out. */
  subtitleColor?: ColorToken;
  titleLines?: number;
  subtitleLines?: number;
  onPress?: () => void;
  /** What swiping the row does, for screen readers: they list it under the row's actions. */
  accessibilityAction?: { label: string; onAction: () => void };
  style?: StyleProp<ViewStyle>;
};

const ACTION = 'row-action';

/** Avatar + title + mono handle/subtitle + right action. Used by Discover and Notifications. */
export function ListRow({
  avatar,
  avatarSize = feed.avatarSize,
  title,
  titleVariant = 'name',
  handle,
  subtitle,
  right,
  avatarBadge,
  highlighted = false,
  subtitleColor = 'muted',
  titleLines = 1,
  subtitleLines = 1,
  onPress,
  accessibilityAction: action,
  style,
}: ListRowProps) {
  const actions: AccessibilityActionInfo[] | undefined = action && [
    { name: ACTION, label: action.label },
  ];
  return (
    <View style={[styles.root, highlighted && styles.highlighted, style]}>
      {/* The right slot sits outside the pressable so its own buttons stay separately focusable. */}
      <Pressable
        disabled={!onPress}
        onPress={onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityActions={actions}
        onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName === ACTION) action?.onAction();
        }}
        style={({ pressed }) => [styles.main, pressed && { opacity: opacity.pressed }]}
      >
        <View>
          <Avatar
            name={avatar.name}
            uri={avatar.uri}
            size={avatarSize}
            online={avatar.online}
            backgroundColor={highlighted ? 'surface' : 'bg'}
          />
          {avatarBadge ? <View style={styles.badge}>{avatarBadge}</View> : null}
        </View>
        <View style={styles.text}>
          <Text variant={titleVariant} numberOfLines={titleLines}>
            {title}
          </Text>
          {handle || subtitle ? (
            <Text variant="caption" color={subtitleColor} numberOfLines={subtitleLines}>
              {handle ? (
                <Text variant="handle" color="muted">
                  @{handle}
                </Text>
              ) : null}
              {handle && subtitle ? ' · ' : null}
              {subtitle}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  main: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: feed.avatarGap,
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: spacing[0.5],
  },
  right: { flexShrink: 0 },
  highlighted: { backgroundColor: colors.surface },
  badge: {
    position: 'absolute',
    right: -spacing[0.5],
    bottom: -spacing[0.5],
  },
});
