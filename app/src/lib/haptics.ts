import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * A light tap, for liking a post. Android uses its system haptics (no vibrator permission needed);
 * iOS a light impact. Never throws: no haptics (web, simulators) is fine.
 */
export function tapHaptic(): void {
  const done =
    Platform.OS === 'android'
      ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Toggle_On)
      : Platform.OS === 'ios'
        ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        : Promise.resolve();
  done.catch(() => undefined);
}
