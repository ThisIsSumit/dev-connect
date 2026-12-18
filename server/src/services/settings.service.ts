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
};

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
