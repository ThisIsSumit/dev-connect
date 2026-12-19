import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { DottedBackground } from '@/components/ui';

export type CoverImageProps = {
  uri?: string;
  /** See DottedBackground. */
  dotsOffsetY?: number;
  style?: StyleProp<ViewStyle>;
};

/** A profile's cover. The dotted one shows without an image, while it loads and if it can't be. */
export function CoverImage({ uri, dotsOffsetY, style }: CoverImageProps) {
  const [brokenUri, setBrokenUri] = useState<string>();
  return (
    <View style={[styles.root, style]}>
      <DottedBackground offsetY={dotsOffsetY} style={StyleSheet.absoluteFill} />
      {uri && uri !== brokenUri ? (
        <Image
          source={uri}
          recyclingKey={uri}
          contentFit="cover"
          accessible={false}
          onError={() => setBrokenUri(uri)}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden' },
});
