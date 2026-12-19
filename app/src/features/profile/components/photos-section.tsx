import { StyleSheet, View } from 'react-native';

import { Avatar, Button, Text } from '@/components/ui';
import type { User } from '@/lib/types';
import { borderWidth, colors, profile, radii, spacing } from '@/theme';

import { type ProfileImage, useProfileImage } from '../api/profile-images';
import { CoverImage } from './cover-image';

/** Edit profile's photo and cover, with Change and Remove. They save on their own, not with Save. */
export function PhotosSection({ user }: { user: User }) {
  const avatar = useProfileImage('avatar');
  const cover = useProfileImage('cover');
  return (
    <View style={styles.root}>
      <View style={styles.group}>
        <Text variant="labelSm" color="textSoft">
          Profile photo
        </Text>
        <View style={styles.row}>
          <Avatar name={user.name} uri={user.avatarUrl} size={profile.avatarSize} />
          <Actions what="profile photo" image={avatar} hasImage={Boolean(user.avatarUrl)} />
        </View>
      </View>
      <View style={styles.group}>
        <Text variant="labelSm" color="textSoft">
          Cover image
        </Text>
        <CoverImage uri={user.coverUrl} style={styles.cover} />
        <Actions what="cover image" image={cover} hasImage={Boolean(user.coverUrl)} />
      </View>
      <Text variant="small" color="muted">
        Images are saved as soon as you pick them.
      </Text>
    </View>
  );
}

function Actions({
  what,
  image,
  hasImage,
}: {
  what: string;
  image: ProfileImage;
  hasImage: boolean;
}) {
  return (
    <View style={styles.actions}>
      <Button
        label={hasImage ? 'Change' : 'Add image'}
        accessibilityLabel={`${hasImage ? 'Change' : 'Add'} ${what}`}
        variant="secondary"
        size="sm"
        loading={image.busy}
        onPress={image.change}
      />
      {hasImage && !image.busy ? (
        <Button
          label="Remove"
          accessibilityLabel={`Remove ${what}`}
          variant="ghost"
          size="sm"
          onPress={image.remove}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing[4] },
  group: { gap: spacing[1.5] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[4] },
  cover: {
    height: profile.coverHeight,
    borderRadius: radii.cardSm,
    borderWidth,
    borderColor: colors.border,
  },
  actions: { flexDirection: 'row', gap: spacing[2] },
});
