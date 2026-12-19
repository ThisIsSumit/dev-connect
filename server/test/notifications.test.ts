import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const svc = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  findProfileByFirebaseUid: vi.fn(),
  listNotifications: vi.fn(),
  markNotificationsRead: vi.fn(),
  saveDevice: vi.fn(),
  removeDevice: vi.fn(),
  announceMessage: vi.fn(),
  setChatOpen: vi.fn(),
  saveMutedChats: vi.fn(),
}));
vi.mock('../src/lib/firebase.js', () => ({ verifyIdToken: svc.verifyIdToken }));
vi.mock('../src/services/users.service.js', () => ({
  findProfileByFirebaseUid: svc.findProfileByFirebaseUid,
}));
vi.mock('../src/services/notifications.service.js', () => ({
  NOTIFICATION_FILTERS: ['mention', 'job'],
  listNotifications: svc.listNotifications,
  markNotificationsRead: svc.markNotificationsRead,
}));
vi.mock('../src/services/devices.service.js', () => ({
  DEVICE_PLATFORMS: ['ios', 'android'],
  saveDevice: svc.saveDevice,
  removeDevice: svc.removeDevice,
}));
vi.mock('../src/services/message-push.service.js', () => ({
  announceMessage: svc.announceMessage,
  setChatOpen: svc.setChatOpen,
}));
vi.mock('../src/services/settings.service.js', () => ({
  NOTIFICATION_KINDS: ['likes'],
  MUTED_CHATS_MAX: 2,
  saveMutedChats: svc.saveMutedChats,
}));
vi.mock('../src/lib/redis.js', () => ({ redis: { eval: () => Promise.resolve([1, 1]) } }));

const { createApp } = await import('../src/app.js');

const app = createApp();
const alex = { id: '7a1c0f0e-0000-4000-8000-000000000001', handle: 'alexchen' };
const id = '7a1c0f0e-0000-8000-8000-000000000009';
const auth = { Authorization: 'Bearer good' };

beforeEach(() => {
  for (const fn of Object.values(svc)) fn.mockReset();
  svc.verifyIdToken.mockResolvedValue({ uid: 'fbAlex' });
  svc.findProfileByFirebaseUid.mockResolvedValue(alex);
  svc.listNotifications.mockResolvedValue({ items: [{ id }], nextCursor: null, unreadCount: 1 });
});

describe('/notifications', () => {
  it('lists your own, by page and type', async () => {
    const res = await request(app).get('/notifications?type=mention&cursor=abc').set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [{ id }], nextCursor: null, unreadCount: 1 });
    expect(svc.listNotifications).toHaveBeenCalledWith(alex.id, { type: 'mention', cursor: 'abc' });
    expect((await request(app).get('/notifications?type=like').set(auth)).status).toBe(400);
  });

  it('marks some or all of yours read', async () => {
    const read = (body: object) => request(app).post('/notifications/read').set(auth).send(body);
    expect((await read({ ids: [id] })).status).toBe(204);
    expect(svc.markNotificationsRead).toHaveBeenLastCalledWith(alex.id, [id]);
    expect((await read({ all: true })).status).toBe(204);
    expect(svc.markNotificationsRead).toHaveBeenLastCalledWith(alex.id, 'all');
    svc.markNotificationsRead.mockClear();
    for (const body of [{}, { ids: [] }, { ids: ['nope'] }, { all: false }]) {
      const res = await read(body);
      expect([res.status, res.body.error.code]).toEqual([400, 'VALIDATION_ERROR']);
    }
    expect(svc.markNotificationsRead).not.toHaveBeenCalled();
  });

  it('refuses anyone without a profile', async () => {
    expect((await request(app).get('/notifications')).status).toBe(401);
    svc.findProfileByFirebaseUid.mockResolvedValue(null);
    expect((await request(app).get('/notifications').set(auth)).status).toBe(403);
  });
});

describe('/devices', () => {
  const token = 'ExponentPushToken[abc-DEF_123]';

  it('saves a push token and removes it', async () => {
    const body = { token, platform: 'android' };
    expect((await request(app).post('/devices').set(auth).send(body)).status).toBe(204);
    expect(svc.saveDevice).toHaveBeenCalledWith(alex.id, body);
    const path = `/devices/${encodeURIComponent(token)}`;
    expect((await request(app).delete(path).set(auth)).status).toBe(204);
    expect(svc.removeDevice).toHaveBeenCalledWith(alex.id, token);
  });

  it('refuses anything else', async () => {
    for (const body of [{ token: 'abc', platform: 'ios' }, { token, platform: 'web' }, { token }]) {
      expect((await request(app).post('/devices').set(auth).send(body)).status).toBe(400);
    }
    expect((await request(app).post('/devices').send({ token })).status).toBe(401);
    expect(svc.saveDevice).not.toHaveBeenCalled();
  });
});

describe('/messages', () => {
  const chat = 'fbAlex_fbKofi';

  it('announces a message with the sender’s own token', async () => {
    const res = await request(app)
      .post(`/messages/${chat}/sent`)
      .set(auth)
      .send({ messageId: 'm1' });
    expect(res.status).toBe(204);
    expect(svc.announceMessage).toHaveBeenCalledWith(
      { uid: 'fbAlex', id: alex.id, idToken: 'good' },
      chat,
      'm1',
    );
  });

  it('keeps the open chat and the muted ones', async () => {
    expect((await request(app).put(`/messages/${chat}/open`).set(auth)).status).toBe(204);
    expect(svc.setChatOpen).toHaveBeenLastCalledWith('fbAlex', chat, true);
    expect((await request(app).delete(`/messages/${chat}/open`).set(auth)).status).toBe(204);
    expect(svc.setChatOpen).toHaveBeenLastCalledWith('fbAlex', chat, false);

    const mute = (conversationIds: string[]) =>
      request(app).put('/messages/muted').set(auth).send({ conversationIds });
    expect((await mute([chat])).status).toBe(204);
    expect(svc.saveMutedChats).toHaveBeenCalledWith(alex.id, [chat]);
    expect((await mute(['nope'])).status).toBe(400);
    expect((await mute([chat, chat, chat])).status).toBe(400);
  });

  it('refuses ids that could reach another document', async () => {
    const path = `/messages/${encodeURIComponent('a_b/messages/x')}/sent`;
    const res = await request(app).post(path).set(auth).send({ messageId: 'm1' });
    expect(res.status).toBe(400);
    const bad = await request(app)
      .post(`/messages/${chat}/sent`)
      .set(auth)
      .send({ messageId: '../x' });
    expect(bad.status).toBe(400);
  });
});
