import { beforeEach, describe, expect, it, vi } from 'vitest';

// BullMQ with its queues in memory: enough to see what's added, and what moves where.
interface FakeJob {
  id: string;
  data: unknown;
  attemptsMade: number;
  failedReason: string;
  finishedOn: number;
  timestamp: number;
  remove: () => Promise<void>;
}
const fake = vi.hoisted(() => ({
  options: new Map<string, unknown>(),
  jobs: new Map<string, FakeJob[]>(),
  added: vi.fn(),
}));
vi.mock('bullmq', () => ({
  Queue: class {
    constructor(
      private readonly name: string,
      options: unknown,
    ) {
      fake.options.set(name, options);
    }
    private list() {
      const list = fake.jobs.get(this.name) ?? [];
      fake.jobs.set(this.name, list);
      return list;
    }
    on() {
      return this;
    }
    async add(name: string, data: unknown, { jobId }: { jobId: string }) {
      await fake.added(this.name, name, data, jobId);
      const list = this.list();
      if (list.some((j) => j.id === jobId)) return;
      const remove = async () => void list.splice(list.indexOf(job), 1);
      const job = {
        id: jobId,
        data,
        attemptsMade: 4,
        failedReason: 'boom',
        finishedOn: 1_800_000_000_000,
        timestamp: 0,
        remove,
      };
      list.push(job);
    }
    getFailed = async () => [...this.list()];
    getWaiting = async () => [...this.list()];
    close = async () => undefined;
  },
}));
vi.mock('../src/lib/redis.js', () => ({ redis: {} }));

const q = await import('../src/jobs/queues.js');
const { listDeadLetters, moveFailedJobs, retryDeadLetters } =
  await import('../src/jobs/dead-letter.js');
const { notificationId } = await import('../src/services/notifications.service.js');

const idsIn = (queue: string) => (fake.jobs.get(queue) ?? []).map((j) => j.id);

beforeEach(() => {
  for (const list of fake.jobs.values()) list.length = 0;
  fake.added.mockReset();
});

describe('adding jobs', () => {
  it('retries three times, waiting longer each time, and doesn’t wait for Redis', async () => {
    await q.enqueueFeedFanout('p1');
    expect(fake.options.get('feed-fanout')).toMatchObject({
      skipWaitingForReady: true,
      defaultJobOptions: { attempts: 4, backoff: { type: 'exponential' } },
    });
  });

  it('adds the same work once, under ids BullMQ accepts', async () => {
    const like = { type: 'like', actorId: 'u1', postId: 'p1' } as const;
    await q.enqueueNotification(like);
    await q.enqueueNotification(like);
    await q.enqueueNotification({ ...like, type: 'repost' });
    await q.enqueueImageDeletion('avatars/uid:1/abc');
    expect(idsIn('notifications')).toEqual(['like.u1.p1', 'repost.u1.p1']);
    expect(idsIn('media')).toEqual(['avatars%2Fuid%3A1%2Fabc']);
  });

  it('answers false instead of throwing when Redis is down', async () => {
    fake.added.mockRejectedValue(new Error('down'));
    expect(await q.enqueueFeedFanout('p1')).toBe(false);
  });
});

describe('the dead-letter list', () => {
  it('takes failed jobs, with what went wrong, and gives them back', async () => {
    await q.enqueueFeedFanout('p1');
    expect(await moveFailedJobs('feed-fanout')).toBe(1);
    expect(idsIn('feed-fanout')).toEqual([]);
    expect(await listDeadLetters()).toEqual([
      {
        queue: 'feed-fanout',
        jobId: 'p1',
        data: { postId: 'p1' },
        error: 'boom',
        attempts: 4,
        failedAt: new Date(1_800_000_000_000).toISOString(),
      },
    ]);

    expect(await retryDeadLetters()).toBe(1);
    expect(await listDeadLetters()).toEqual([]);
    expect(idsIn('feed-fanout')).toEqual(['p1']);
  });

  it('takes scheduled jobs, whose ids have ":" in them', async () => {
    await q.getQueue('notifications').add('x', {}, { jobId: 'repeat:match-jobs:1' });
    await moveFailedJobs('notifications');
    expect(idsIn('dead-letter')).toEqual(['notifications.repeat.match-jobs.1.1800000000000']);
    await retryDeadLetters();
    expect(idsIn('notifications')).toEqual(['repeat.match-jobs.1']);
  });

  it('keeps a job in its queue when it can’t be moved', async () => {
    await q.enqueueFeedFanout('p1');
    fake.added.mockRejectedValue(new Error('down'));
    await expect(moveFailedJobs('feed-fanout')).rejects.toThrow('down');
    expect(idsIn('feed-fanout')).toEqual(['p1']);
  });
});

describe('notificationId', () => {
  it('is the same uuid for the same event and differs between events', () => {
    const like = { type: 'like', actorId: 'u1', userId: 'me', postId: 'p1' } as const;
    expect(notificationId(like)).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(notificationId({ ...like })).toBe(notificationId(like));
    expect(notificationId({ ...like, type: 'repost' })).not.toBe(notificationId(like));
    // One for all the likes of a post, but one for each person mentioned in it.
    expect(notificationId({ ...like, actorId: 'u2' })).toBe(notificationId(like));
    const mention = { ...like, type: 'mention' } as const;
    expect(notificationId({ ...mention, userId: 'you' })).not.toBe(notificationId(mention));
    expect(notificationId({ ...mention, commentId: 'c1' })).not.toBe(notificationId(mention));
  });
});
