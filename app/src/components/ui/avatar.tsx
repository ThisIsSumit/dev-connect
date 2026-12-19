import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import {
  avatarFills,
  avatarSizes,
  borderWidth,
  colors,
  radii,
  type AvatarSize,
  type ColorToken,
} from '@/theme';

import { Text } from './text';

export type AvatarProps = {
  /** Full name or handle; the initials are taken from it. */
  name: string;
  /** Their photo. The initials show without one, while it loads and if it can't be loaded. */
  uri?: string;
  size?: AvatarSize;
  /** Fill colour token. Defaults to one of `avatarFills`, picked from `name` so it's stable. */
  color?: ColorToken;
  /** Shows the online dot at the bottom right. */
  online?: boolean;
  /** Draws a ring around the avatar. */
  ring?: boolean;
  ringColor?: ColorToken;
  /** Ring thickness. Defaults to the 1px border. */
  ringWidth?: number;
  /** Space between the avatar and its ring, filled with `backgroundColor`. */
  ringGap?: number;
  /** Colour behind the avatar; the online dot's border and the ring gap use it. */
  backgroundColor?: ColorToken;
  style?: StyleProp<ViewStyle>;
};

/** Token fills light enough that the initials should be dark. */
const LIGHT_FILLS: readonly ColorToken[] = [
  'text',
  'textSoft',
  'muted',
  'accent',
  'success',
  'like',
];

export function getInitials(name: string): string {
  const words = name
    .replace(/^@/, '')
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean);
  const first = words[0]?.[0] ?? '';
  const second = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : (words[0]?.[1] ?? '');
  return (first + second).toUpperCase() || '?';
}

function fillFor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return avatarFills[Math.abs(hash) % avatarFills.length] ?? avatarFills[0];
}

export function Avatar({
  name,
  uri,
  size = 40,
  color,
  online = false,
  ring = false,
  ringColor = 'border',
  ringWidth = borderWidth,
  ringGap = 0,
  backgroundColor = 'bg',
  style,
}: AvatarProps) {
  const fill = color ? colors[color] : fillFor(name);
  const initialsColor: ColorToken = color && LIGHT_FILLS.includes(color) ? 'bg' : 'text';
  const { fontSize, dot } = avatarSizes[size];
  const [brokenUri, setBrokenUri] = useState<string>();
  const outset = ring ? ringWidth + ringGap : 0;

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={online ? `${name}, online` : name}
      style={[{ width: size, height: size }, style]}
    >
      {ring ? (
        <View
          style={[
            styles.ring,
            {
              top: -outset,
              left: -outset,
              right: -outset,
              bottom: -outset,
              borderWidth: ringWidth,
              borderColor: colors[ringColor],
              backgroundColor: colors[backgroundColor],
            },
          ]}
        />
      ) : null}
      <View style={[styles.circle, { backgroundColor: fill }]}>
        <Text
          variant="name"
          color={initialsColor}
          style={{ fontSize, lineHeight: Math.round(fontSize * 1.2) }}
          allowFontScaling={false}
          importantForAccessibility="no"
        >
          {getInitials(name)}
        </Text>
        {uri && uri !== brokenUri ? (
          <Image
            source={uri}
            recyclingKey={uri}
            contentFit="cover"
            onError={() => setBrokenUri(uri)}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
      </View>
      {online && (
        <View
          style={[
            styles.dot,
            {
              width: dot,
              height: dot,
              borderColor: colors[backgroundColor],
            },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    borderRadius: radii.full,
  },
  circle: {
    flex: 1,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  dot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    borderRadius: radii.full,
    borderWidth,
    backgroundColor: colors.success,
  },
});
