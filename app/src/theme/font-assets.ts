// Per-weight subpath imports so only these 6 .ttf files get bundled
// (importing from the package root pulls in every weight + italic).
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono/400Regular';
import { JetBrainsMono_600SemiBold } from '@expo-google-fonts/jetbrains-mono/600SemiBold';

import type { FontFamily } from './tokens';

/**
 * Passed to `useFonts` in the root layout. The keys become the registered family names and must
 * match `fonts` in tokens.ts exactly; the type below enforces that.
 */
export const fontAssets = {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  JetBrainsMono_400Regular,
  JetBrainsMono_600SemiBold,
} satisfies Record<FontFamily, number>;
