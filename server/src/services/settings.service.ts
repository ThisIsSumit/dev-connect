import { eq } from 'drizzle-orm';

import { db } from '../db/client.js';
import { notificationSettings } from '../db/schema/index.js';

export const NOTIFICATION_KINDS = [
  'likes',
  'comments',
  'mentions',
  'reposts',
  'follows',
  'jobs',
  'messages',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];
export type NotificationSettings = Record<NotificationKind, boolean>;

const DEFAULTS: NotificationSettings = {
  likes: true,
  comments: true,
  mentions: true,
  reposts: true,
  follows: true,
  jobs: true,
  messages: true,
};

export const MUTED_CHATS_MAX = 500;

function pick(row: NotificationSettings): NotificationSettings {
  return Object.fromEntries(NOTIFICATION_KINDS.map((k) => [k, row[k]])) as NotificationSettings;
}

/** Everything on until the user changes something. */
export async function getNotificationSettings(userId: string): Promise<NotificationSettings> {
  const [row] = await db
    .select()
    .from(notificationSettings)
    .where(eq(notificationSettings.userId, userId))
    .limit(1);
  return row ? pick(row) : { ...DEFAULTS };
}

/** Changes the kinds given; the rest keep their value. */
export async function updateNotificationSettings(
  userId: string,
  changes: Partial<NotificationSettings>,
): Promise<NotificationSettings> {
  const [row] = await db
    .insert(notificationSettings)
    .values({ ...DEFAULTS, ...changes, userId })
    .onConflictDoUpdate({
      target: notificationSettings.userId,
      set: { ...changes, updatedAt: new Date() },
    })
    .returning();
  if (!row) throw new Error('Upsert into notification_settings returned no row');
  return pick(row);
}

/** Conversations the user muted in the app, so they don't push. Replaces the whole list. */
export async function saveMutedChats(userId: string, mutedChats: string[]): Promise<void> {
  await db
    .insert(notificationSettings)
    .values({ ...DEFAULTS, userId, mutedChats })
    .onConflictDoUpdate({ target: notificationSettings.userId, set: { mutedChats } });
}

export async function isChatMuted(userId: string, conversationId: string): Promise<boolean> {
  const [row] = await db
    .select({ mutedChats: notificationSettings.mutedChats })
    .from(notificationSettings)
    .where(eq(notificationSettings.userId, userId));
  return row?.mutedChats.includes(conversationId) ?? false;
}
