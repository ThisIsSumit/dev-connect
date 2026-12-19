import { and, eq, sql } from 'drizzle-orm';

import { db } from '../db/client.js';
import { devicePlatform, devices } from '../db/schema/index.js';

export const DEVICE_PLATFORMS = devicePlatform.enumValues;
export type DevicePlatform = (typeof DEVICE_PLATFORMS)[number];

/** Enough for anyone's phones and tablets. */
const MAX_DEVICES = 20;

/** Sends this phone's pushes to `userId` from now on, whoever had it before. */
export async function saveDevice(
  userId: string,
  device: { token: string; platform: DevicePlatform },
): Promise<void> {
  const owner = { userId, platform: device.platform, lastSeenAt: new Date() };
  await db
    .insert(devices)
    .values({ token: device.token, ...owner })
    .onConflictDoUpdate({ target: devices.token, set: owner });
}

/** Stops pushes to one of the user's phones. Fine if it isn't there. */
export async function removeDevice(userId: string, token: string): Promise<void> {
  await db.delete(devices).where(and(eq(devices.token, token), eq(devices.userId, userId)));
}

/** Forgets a phone the app was removed from. */
export async function forgetDevice(token: string): Promise<void> {
  await db.delete(devices).where(eq(devices.token, token));
}

/** The user's push tokens, most recently used first. */
export async function listDeviceTokens(userId: string): Promise<string[]> {
  const rows = await db
    .select({ token: devices.token })
    .from(devices)
    .where(eq(devices.userId, userId))
    .orderBy(sql`${devices.lastSeenAt} desc`)
    .limit(MAX_DEVICES);
  return rows.map((row) => row.token);
}
