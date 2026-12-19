import type { PublicNotification } from '../services/notifications.service.js';
import { skillTag } from './skill-tag.js';

/** Android notification channels. The app creates them (app/src/lib/push): keep both the same. */
export type PushChannel = 'activity' | 'messages';

/** What a phone shows for a notification, and where tapping it goes. */
export interface PushContent {
  title: string;
  body: string;
  /** A route in the app. */
  url: string;
  channel: PushChannel;
  /** A newer push with the same tag replaces this one on the phone. */
  tag: string;
  /** For the app: marks this one read when it's tapped. */
  notificationId?: string;
  /** For the app: not shown while this chat is open. */
  conversationId?: string;
}

const BODY_MAX = 160;

/** One line of at most 160 characters, cut with an ellipsis. */
export function excerpt(text: string, max = BODY_MAX): string {
  const line = text.replace(/\s+/g, ' ').trim();
  const characters = [...line];
  return characters.length > max
    ? `${characters
        .slice(0, max - 1)
        .join('')
        .trimEnd()}…`
    : line;
}

/** Share of the job's tags that are among these skills, in percent. As on the app's job cards. */
export function stackMatch(tags: readonly string[], skills: readonly string[]): number {
  if (tags.length === 0) return 0;
  const mine = new Set(skills.map(skillTag));
  return Math.round((tags.filter((tag) => mine.has(skillTag(tag))).length / tags.length) * 100);
}

/** "Kabir Singh", "Kabir Singh and 1 other", "Kabir Singh and 47 others". */
const withOthers = (name: string, others: number) =>
  others === 0 ? name : `${name} and ${others} ${others === 1 ? 'other' : 'others'}`;

/** The push for a notification. `skills` are the recipient's. */
export function pushContent(n: PublicNotification, skills: readonly string[]): PushContent {
  const base = { channel: 'activity', tag: n.id, notificationId: n.id } as const;
  switch (n.type) {
    case 'like':
    case 'repost': {
      const did = n.type === 'like' ? 'liked' : 'reposted';
      return {
        ...base,
        title: `${withOthers(n.actor.name, n.others)} ${did} your post`,
        body: excerpt(n.post.body),
        url: `/post/${n.post.id}`,
      };
    }
    case 'comment':
      return {
        ...base,
        title: `${n.actor.name} commented on your post`,
        body: excerpt(n.excerpt),
        url: `/post/${n.post.id}`,
      };
    case 'mention':
      return {
        ...base,
        title: `${n.actor.name} mentioned you in a ${n.source}`,
        body: excerpt(n.excerpt),
        url: `/post/${n.post.id}`,
      };
    case 'follow':
      return {
        ...base,
        title: `${n.actor.name} started following you`,
        body: `@${n.actor.handle}`,
        url: `/user/${n.actor.handle}`,
      };
    case 'job':
      return {
        ...base,
        title: `New job match: ${n.job.title} at ${n.job.company}`,
        body: `${stackMatch(n.job.tags, skills)}% stack match · ${n.job.location}`,
        url: '/discover',
      };
  }
}
