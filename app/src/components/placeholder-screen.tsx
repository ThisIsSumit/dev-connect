/**
 * Temporary stand-in for screens that aren't built yet. Shows the screen name, what data it will
 * use, and links for exercising navigation. Delete once every screen is real.
 */
import { router, type Href } from 'expo-router';
import { ChevronLeft, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import type { Edge } from 'react-native-safe-area-context';

import { Button, IconButton, Screen, Text } from '@/components/ui';
import { spacing } from '@/theme';

export type PlaceholderLink = { label: string; href: Href };

export type PlaceholderScreenProps = {
  title: string;
  /** e.g. "6 posts from mocks/posts.ts". */
  description?: string;
  links?: readonly PlaceholderLink[];
  /** Shows a back (stack) or close (modal) button. */
  dismiss?: 'back' | 'close';
  /** Tab screens leave the bottom edge to the tab bar. */
  edges?: readonly Edge[];
};

export function PlaceholderScreen({
  title,
  description,
  links = [],
  dismiss,
  edges,
}: PlaceholderScreenProps) {
  return (
    <Screen padded edges={edges} contentStyle={styles.content}>
      {dismiss ? (
        <IconButton
          icon={dismiss === 'close' ? X : ChevronLeft}
          iconSize="lg"
          accessibilityLabel={dismiss === 'close' ? 'Close' : 'Back'}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={styles.dismiss}
        />
      ) : null}
      <Text variant="screenTitle">{title}</Text>
      {description ? (
        <Text variant="body" color="muted">
          {description}
        </Text>
      ) : null}
      <Text variant="meta" color="muted">
        Placeholder: screen not built yet.
      </Text>
      {links.length > 0 ? (
        <View style={styles.links}>
          {links.map((link) => (
            <Button
              key={link.label}
              label={link.label}
              variant="outline"
              size="sm"
              onPress={() => router.push(link.href)}
            />
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing[2],
    paddingTop: spacing[4],
  },
  dismiss: { marginLeft: -spacing[3] },
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
    marginTop: spacing[4],
  },
});
