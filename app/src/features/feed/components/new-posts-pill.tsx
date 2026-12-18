import { ArrowUp } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { Button } from '@/components/ui';
import { spacing } from '@/theme';

import { NEW_POSTS_MAX } from '../api/feed';

export type NewPostsPillProps = {
  count: number;
  onPress: () => void;
};

const label = (count: number) =>
  count >= NEW_POSTS_MAX
    ? `${NEW_POSTS_MAX}+ new posts`
    : `${count} new ${count === 1 ? 'post' : 'posts'}`;

/** Floats over the top of the feed when posts arrived after it loaded. Tap: scroll up and load them. */
export function NewPostsPill({ count, onPress }: NewPostsPillProps) {
  return (
    <Animated.View entering={FadeIn} exiting={FadeOut} style={styles.wrap} pointerEvents="box-none">
      {/* Button hugs its label with alignSelf: flex-start; the wrapper lets the row centre it. */}
      <View>
        <Button
          label={label(count)}
          icon={ArrowUp}
          size="sm"
          onPress={onPress}
          accessibilityHint="Scrolls to the top and shows them"
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: spacing[3],
    left: 0,
    right: 0,
    alignItems: 'center',
  },
});
