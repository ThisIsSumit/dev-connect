import { Expo, type ExpoPushMessage } from 'expo-server-sdk';

import { enqueuePushReceipts } from '../jobs/queues.js';
import { env } from '../lib/env.js';
import { logger } from '../lib/logger.js';
import type { PushContent } from '../lib/push-content.js';
import { redis } from '../lib/redis.js';
import { forgetDevice, listDeviceTokens } from './devices.service.js';

const expo = new Expo(env.EXPO_ACCESS_TOKEN ? { accessToken: env.EXPO_ACCESS_TOKEN } : {});

const SENT_SECONDS = 24 * 60 * 60;
/** A phone that was off this long doesn't get old news when it comes back. */
const TTL_SECONDS = 24 * 60 * 60;

/** APNs refuses a longer collapse id. */
const COLLAPSE_ID_MAX = 64;

function toMessage(token: string, push: PushContent): ExpoPushMessage {
  const { title, body, url, channel, tag, notificationId, conversationId } = push;
  return {
    to: token,
    title,
    body,
    data: { url, notificationId, conversationId },
    sound: 'default',
    channelId: channel,
    // Android may hold back anything less while the phone sleeps.
    priority: 'high',
    ttl: TTL_SECONDS,
    // `tag` replaces what's on an Android phone, `collapseId` the same on an iPhone.
    tag,
    collapseId: tag.slice(0, COLLAPSE_ID_MAX),
  };
}

/**
 * Pushes to every phone the user is signed in on. `event` names what it's about: each one is sent
 * once, however often the job runs. Better to lose a push when the worker dies halfway than to
 * buzz someone twice.
 */
export async function sendPush(userId: string, event: string, push: PushContent): Promise<void> {
  const tokens = await listDeviceTokens(userId);
  if (tokens.length === 0) return;
  const sentKey = `push:sent:${event}`;
  if ((await redis.set(sentKey, '1', 'EX', SENT_SECONDS, 'NX')) === null) return;

  let tickets;
  try {
    tickets = await expo.sendPushNotificationsAsync(tokens.map((token) => toMessage(token, push)));
  } catch (err) {
    // Nothing was accepted, so the retry may send it.
    await redis.del(sentKey);
    throw err;
  }

  // Receipts say whether Apple and Google took it.
  const receipts: Record<string, string> = {};
  for (const [i, ticket] of tickets.entries()) {
    const token = tokens[i] ?? '';
    if (ticket.status === 'ok') receipts[ticket.id] = token;
    else await refused(token, ticket.details?.error, ticket.message);
  }
  if (Object.keys(receipts).length > 0) await enqueuePushReceipts(receipts);
}

async function refused(token: string, error: string | undefined, message: string): Promise<void> {
  if (error === 'DeviceNotRegistered') {
    await forgetDevice(token);
    return;
  }
  // InvalidCredentials: the Expo project has no FCM or APNs key yet (README, Push notifications).
  logger.error({ error, message }, 'A push notification was refused');
}

/** Checks what became of sent pushes: receipt id → the token it went to. */
export async function checkPushReceipts(receipts: Readonly<Record<string, string>>): Promise<void> {
  const results = await expo.getPushNotificationReceiptsAsync(Object.keys(receipts));
  for (const [id, receipt] of Object.entries(results)) {
    const token = receipts[id];
    if (token && receipt.status === 'error') {
      await refused(token, receipt.details?.error, receipt.message);
    }
  }
}
