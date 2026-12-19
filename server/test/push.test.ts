import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MessagePushJob } from '../src/jobs/queues.js';
import type { PublicNotification } from '../src/services/notifications.service.js';

const svc = vi.hoisted(() => ({
  send: vi.fn(),
  receipts: vi.fn(),
  forgetDevice: vi.fn(),
  listDeviceTokens: vi.fn(),
  enqueuePushReceipts: vi.fn(),
  enqueueMessagePush: vi.fn(),
  readChatMessage: vi.fn(),
  recipient: vi.fn(),
  settings: vi.fn(),
  isChatMuted: vi.fn(),
  getUserById: vi.fn(),
}));
const store = vi.hoisted(() => new Map<string, string>());
vi.mock('expo-server-sdk', () => ({
  Expo: class {
    sendPushNotificationsAsync = svc.send;
    getPushNotificationReceiptsAsync = svc.receipts;
  },
}));
vi.mock('../src/lib/redis.js', () => ({
  redis: {
    set: (key: string, value: string, ...options: unknown[]) => {
      if (options.includes('NX') && store.has(key)) return Promise.resolve(null);
      store.set(key, value);
      return Promise.resolve('OK');
    },
    del: (key: string) => Promise.resolve(Number(store.delete(key))),
    exists: (key: string) => Promise.resolve(Number(store.has(key))),
  },
}));
vi.mock('../src/db/client.js', () => ({
  db: { select: () => ({ from: () => ({ where: svc.recipient }) }) },
}));
vi.mock('../src/jobs/queues.js', () => ({
  enqueuePushReceipts: svc.enqueuePushReceipts,
  enqueueMessagePush: svc.enqueueMessagePush,
}));
vi.mock('../src/lib/firestore.js', () => ({ readChatMessage: svc.readChatMessage }));
vi.mock('../src/services/devices.service.js', () => ({
  forgetDevice: svc.forgetDevice,
  listDeviceTokens: svc.listDeviceTokens,
}));
vi.mock('../src/services/settings.service.js', () => ({
  getNotificationSettings: svc.settings,
  isChatMuted: svc.isChatMuted,
}));
vi.mock('../src/services/users.service.js', () => ({ getUserById: svc.getUserById }));

const { checkPushReceipts, sendPush } = await import('../src/services/push.service.js');
const { announceMessage, sendMessagePush, setChatOpen } =
  await import('../src/services/message-push.service.js');
const { mentionedHandles } = await import('../src/lib/mentions.js');
const { excerpt, pushContent, stackMatch } = await import('../src/lib/push-content.js');

beforeEach(() => {
  store.clear();
  for (const fn of Object.values(svc)) fn.mockReset();
  svc.listDeviceTokens.mockResolvedValue(['t1', 't2']);
  svc.send.mockResolvedValue([
    { status: 'ok', id: 'r1' },
    { status: 'ok', id: 'r2' },
  ]);
});

const content = { title: 'T', body: 'B', url: '/post/p', channel: 'activity', tag: 'n1' } as const;

describe('sendPush', () => {
  it('sends each event once, to every phone', async () => {
    await sendPush('me', 'n1:1', content);
    await sendPush('me', 'n1:1', content);
    expect(svc.send).toHaveBeenCalledTimes(1);
    expect(svc.send.mock.calls[0]?.[0]).toMatchObject([
      { to: 't1', title: 'T', channelId: 'activity', tag: 'n1', data: { url: '/post/p' } },
      { to: 't2' },
    ]);
    expect(svc.enqueuePushReceipts).toHaveBeenCalledWith({ r1: 't1', r2: 't2' });
    await sendPush('me', 'n1:2', content);
    expect(svc.send).toHaveBeenCalledTimes(2);
  });

  it('can be retried when Expo can’t be reached', async () => {
    svc.send.mockRejectedValueOnce(new Error('down'));
    await expect(sendPush('me', 'n1:1', content)).rejects.toThrow('down');
    await sendPush('me', 'n1:1', content);
    expect(svc.send).toHaveBeenCalledTimes(2);
  });

  it('forgets phones the app is gone from, whenever Expo finds out', async () => {
    const gone = {
      status: 'error',
      message: 'gone',
      details: { error: 'DeviceNotRegistered' },
    };
    svc.send.mockResolvedValue([gone, { status: 'ok', id: 'r2' }]);
    await sendPush('me', 'n1:1', content);
    expect(svc.forgetDevice.mock.calls).toEqual([['t1']]);

    svc.receipts.mockResolvedValue({
      r2: gone,
      r3: { status: 'error', message: 'no key', details: { error: 'InvalidCredentials' } },
    });
    await checkPushReceipts({ r2: 't2', r3: 't3' });
    expect(svc.forgetDevice.mock.calls).toEqual([['t1'], ['t2']]);
  });
});

describe('chat messages', () => {
  const chat = 'alex_kofi';
  const job: MessagePushJob = {
    type: 'message',
    messageId: 'm1',
    conversationId: chat,
    senderId: 'p-alex',
    recipientId: 'p-kofi',
    recipientUid: 'kofi',
    preview: 'Hello',
    sentAt: Date.now(),
  };
  const sender = { uid: 'alex', id: 'p-alex', idToken: 'tok' };

  beforeEach(() => {
    svc.settings.mockResolvedValue({ messages: true });
    svc.isChatMuted.mockResolvedValue(false);
    svc.getUserById.mockResolvedValue({ name: 'Alex Chen' });
    svc.recipient.mockResolvedValue([{ id: 'p-kofi' }]);
  });

  it('pushes the sender’s name and the message, opening the chat', async () => {
    await sendMessagePush(job);
    expect(svc.send.mock.calls[0]?.[0][0]).toMatchObject({
      title: 'Alex Chen',
      body: 'Hello',
      channelId: 'messages',
      data: { url: `/chat/${chat}`, conversationId: chat },
    });
  });

  it('stays quiet while they have that chat open', async () => {
    await setChatOpen('kofi', chat, true);
    await sendMessagePush(job);
    expect(svc.send).not.toHaveBeenCalled();
    // The sender having it open makes no difference.
    await setChatOpen('kofi', chat, false);
    await setChatOpen('alex', chat, true);
    await sendMessagePush(job);
    expect(svc.send).toHaveBeenCalledTimes(1);
  });

  it('stays quiet when messages are off, the chat is muted or it’s old news', async () => {
    svc.isChatMuted.mockResolvedValueOnce(true);
    await sendMessagePush(job);
    svc.settings.mockResolvedValueOnce({ messages: false });
    await sendMessagePush(job);
    await sendMessagePush({ ...job, sentAt: Date.now() - 2 * 60 * 60 * 1000 });
    expect(svc.send).not.toHaveBeenCalled();
  });

  it('only announces a message you sent yourself', async () => {
    const message = { senderId: 'alex', type: 'image', text: '', createdAt: new Date() };
    svc.readChatMessage.mockResolvedValue(message);
    await announceMessage(sender, chat, 'm1');
    expect(svc.readChatMessage).toHaveBeenCalledWith('tok', chat, 'm1');
    expect(svc.enqueueMessagePush).toHaveBeenCalledWith(
      expect.objectContaining({ recipientId: 'p-kofi', preview: 'Sent a photo' }),
    );
    svc.enqueueMessagePush.mockClear();

    svc.readChatMessage.mockResolvedValue({ ...message, senderId: 'kofi' });
    await expect(announceMessage(sender, chat, 'm1')).rejects.toMatchObject({ status: 404 });
    svc.readChatMessage.mockResolvedValue(null);
    await expect(announceMessage(sender, chat, 'm1')).rejects.toMatchObject({ status: 404 });
    await expect(announceMessage(sender, 'bob_kofi', 'm1')).rejects.toMatchObject({ status: 400 });
    expect(svc.enqueueMessagePush).not.toHaveBeenCalled();
  });
});

describe('mentionedHandles', () => {
  it('finds handles, once each', () => {
    expect(mentionedHandles('@Mara and @priya.codes, see (@ada_b). Thanks @mara.')).toEqual([
      'mara',
      'priya.codes',
      'ada_b',
    ]);
  });

  it('leaves emails, packages and code alone', () => {
    expect(
      mentionedHandles('me@site.dev @types/node npm/@scope `@override` @a x@@y example.com/@mara'),
    ).toEqual([]);
  });
});

describe('what a push says', () => {
  const actor = { name: 'Kabir Singh', handle: 'kabir' };
  const post = { id: 'p1', body: 'Cut our app’s\ncold start' };
  const n = (fields: object) =>
    ({ id: 'n1', createdAt: '', read: false, actor, post, ...fields }) as PublicNotification;

  it('groups likes and reposts', () => {
    const title = (type: string, others: number) => pushContent(n({ type, others }), []).title;
    expect(title('like', 0)).toBe('Kabir Singh liked your post');
    expect(title('like', 1)).toBe('Kabir Singh and 1 other liked your post');
    expect(title('repost', 47)).toBe('Kabir Singh and 47 others reposted your post');
  });

  it('opens the post, the profile or Discover', () => {
    expect(pushContent(n({ type: 'mention', source: 'comment', excerpt: 'hi' }), [])).toMatchObject(
      {
        title: 'Kabir Singh mentioned you in a comment',
        body: 'hi',
        url: '/post/p1',
        notificationId: 'n1',
      },
    );
    expect(pushContent(n({ type: 'follow' }), []).url).toBe('/user/kabir');
    const job = {
      title: 'Intern',
      company: 'Lumen',
      location: 'Pune',
      tags: ['react-native', 'go'],
    };
    expect(pushContent(n({ type: 'job', job }), ['React Native'])).toMatchObject({
      title: 'New job match: Intern at Lumen',
      body: '50% stack match · Pune',
      url: '/discover',
    });
  });

  it('keeps to one line', () => {
    expect(excerpt('a\n\n b')).toBe('a b');
    expect(excerpt('abcdef', 4)).toBe('abc…');
    expect(stackMatch([], ['x'])).toBe(0);
  });
});
