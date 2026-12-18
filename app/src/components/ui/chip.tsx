import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import {
  borderWidth,
  chipSizes,
  colors,
  opacity,
  radii,
  surfaceColors,
  touchTarget,
  type ColorToken,
} from '@/theme';

import { Text } from './text';

type CommonProps = {
  label: string;
  style?: StyleProp<ViewStyle>;
};

/** Filter pill. Selected = light fill + dark text; otherwise just an outline. */
export type FilterChipProps = CommonProps & {
  variant: 'filter';
  selected?: boolean;
  onPress?: () => void;
  disabled?: boolean;
};

/** Mono skill tag on surface2, no border (profile skills). Pressable when `onPress` is given. */
export type TagChipProps = CommonProps & {
  variant: 'tag';
  onPress?: () => void;
};

/** Mono hashtag on surface with a border (Discover trending stacks). */
export type TopicChipProps = CommonProps & {
  variant: 'topic';
  onPress?: () => void;
};

/** Small sans label on surface2 (job-card facts). `tone="success"` for the stack-match chip. */
export type MetaChipProps = CommonProps & {
  variant: 'meta';
  tone?: 'default' | 'success';
};

/** Static status badge, e.g. SHIPPED or OPEN TO WORK. Shown uppercase in the success colour. */
export type StatusChipProps = CommonProps & {
  variant: 'status';
};

export type ChipProps =
  FilterChipProps | TagChipProps | TopicChipProps | MetaChipProps | StatusChipProps;

function slopFor(height: number) {
  const v = Math.max(0, (touchTarget - height) / 2);
  return { top: v, bottom: v };
}

export function Chip(props: ChipProps) {
  switch (props.variant) {
    case 'filter':
      return <FilterChip {...props} />;
    case 'tag':
      return <MonoChip {...props} sizeStyle={styles.tag} height={chipSizes.tag.height} />;
    case 'topic':
      return <MonoChip {...props} sizeStyle={styles.topic} height={chipSizes.topic.height} />;
    case 'meta':
      return <MetaChip {...props} />;
    case 'status':
      return <StatusChip {...props} />;
  }
}

function FilterChip({ label, selected = false, onPress, disabled, style }: FilterChipProps) {
  const border: ColorToken = selected ? 'text' : 'border';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled: Boolean(disabled) }}
      hitSlop={slopFor(chipSizes.filter.height)}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        styles.filter,
        { borderColor: colors[border] },
        selected && { backgroundColor: colors.text },
        pressed && { opacity: opacity.pressed },
        disabled && { opacity: opacity.disabled },
        style,
      ]}
    >
      <Text variant="chip" color={selected ? 'bg' : 'textSoft'} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function MonoChip({
  label,
  onPress,
  style,
  sizeStyle,
  height,
}: (TagChipProps | TopicChipProps) & { sizeStyle: ViewStyle; height: number }) {
  const content = (
    <Text variant="tag" color="textSoft" numberOfLines={1}>
      {label}
    </Text>
  );

  if (!onPress) {
    return <View style={[styles.base, sizeStyle, style]}>{content}</View>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={slopFor(height)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        sizeStyle,
        pressed && { opacity: opacity.pressed },
        style,
      ]}
    >
      {content}
    </Pressable>
  );
}

function MetaChip({ label, tone = 'default', style }: MetaChipProps) {
  const success = tone === 'success';
  return (
    <View style={[styles.base, styles.meta, success && styles.metaSuccess, style]}>
      <Text variant="small" color={success ? 'success' : 'textSoft'} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function StatusChip({ label, style }: StatusChipProps) {
  return (
    <View accessible accessibilityLabel={label} style={[styles.base, styles.status, style]}>
      <Text variant="status" color="success" numberOfLines={1} style={styles.uppercase}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filter: {
    height: chipSizes.filter.height,
    paddingHorizontal: chipSizes.filter.paddingHorizontal,
    borderRadius: radii.full,
    borderWidth,
  },
  tag: {
    height: chipSizes.tag.height,
    paddingHorizontal: chipSizes.tag.paddingHorizontal,
    borderRadius: radii.chipSm,
    backgroundColor: colors.surface2,
  },
  topic: {
    height: chipSizes.topic.height,
    paddingHorizontal: chipSizes.topic.paddingHorizontal,
    borderRadius: radii.chip,
    borderWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  meta: {
    height: chipSizes.meta.height,
    paddingHorizontal: chipSizes.meta.paddingHorizontal,
    borderRadius: radii.chipSm,
    backgroundColor: colors.surface2,
  },
  metaSuccess: { backgroundColor: surfaceColors.matchFill },
  status: {
    height: chipSizes.status.height,
    paddingHorizontal: chipSizes.status.paddingHorizontal,
    borderRadius: radii.chipSm,
    borderWidth,
    borderColor: surfaceColors.statusBorder,
  },
  uppercase: { textTransform: 'uppercase' },
});
