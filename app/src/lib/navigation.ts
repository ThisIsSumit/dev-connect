import { router } from 'expo-router';

/** Opens the feed of posts with a tag (lowercase, without the #). */
export const openTag = (tag: string) => router.push({ pathname: '/tag/[tag]', params: { tag } });
