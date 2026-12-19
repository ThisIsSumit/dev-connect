import type { Conversation, ISODateString, Message, MessagePreview, User } from '@/lib/types';

import { repos } from './posts';

import { ago } from './time';
import { currentUser, hana, jonas, mara, priya } from './users';

const ME = currentUser.id;

/** `readAt`: when the person it was sent to read it. */
export type MockMessage = Message & { readAt?: ISODateString };

/** All messages, oldest first, grouped by conversation id. */
export const messagesByConversation: Readonly<Record<string, readonly MockMessage[]>> = {
  c_priya: [
    {
      id: 'm1',
      conversationId: 'c_priya',
      senderId: ME,
      body: 'Your debounce post saved me an afternoon.',
      sentAt: ago({ m: 40 }),
      readAt: ago({ m: 38 }),
    },
    {
      id: 'm2',
      conversationId: 'c_priya',
      senderId: priya.id,
      body: 'Ha, glad it helped! Are you using it with React Query?',
      sentAt: ago({ m: 31 }),
    },
    {
      id: 'm3',
      conversationId: 'c_priya',
      senderId: priya.id,
      body: 'This is how I wire it:',
      code: {
        language: 'typescript',
        filename: 'search.ts',
        code: `const search = debounce(async (q: string) => {
  await queryClient.prefetchQuery({ queryKey: ['search', q], queryFn: () => api.search(q) });
}, 250);`,
      },
      sentAt: ago({ m: 30 }),
    },
  ],
  c_mara: [
    {
      id: 'm4',
      conversationId: 'c_mara',
      senderId: mara.id,
      body: 'Thanks for the PR on ferro-http!',
      sentAt: ago({ h: 5 }),
      readAt: ago({ h: 5 }),
    },
    {
      id: 'm4b',
      conversationId: 'c_mara',
      senderId: mara.id,
      body: 'Here is the repo if you want to look at the shutdown path first:',
      repo: repos.ferroHttp,
      sentAt: ago({ h: 5 }),
      readAt: ago({ h: 5 }),
    },
    {
      id: 'm5',
      conversationId: 'c_mara',
      senderId: ME,
      body: 'Happy to. The h2 flow-control tests were fun.',
      sentAt: ago({ h: 4 }),
      readAt: ago({ h: 4 }),
    },
    {
      id: 'm6',
      conversationId: 'c_mara',
      senderId: mara.id,
      body: 'Merged. Want to pair on the graceful shutdown bit next week?',
      sentAt: ago({ h: 2 }),
    },
  ],
  c_jonas: [
    {
      id: 'm7',
      conversationId: 'c_jonas',
      senderId: jonas.id,
      body: 'Saw you are hiring RN folks, is the role still open?',
      sentAt: ago({ d: 1 }),
      readAt: ago({ d: 1 }),
    },
    {
      id: 'm8',
      conversationId: 'c_jonas',
      senderId: ME,
      body: 'It is! Sending you the details now.',
      sentAt: ago({ h: 20 }),
      readAt: ago({ h: 19 }),
    },
  ],
  c_hana: [
    {
      id: 'm9',
      conversationId: 'c_hana',
      senderId: hana.id,
      body: 'Would love your feedback on the new tinyqueue API.',
      sentAt: ago({ d: 3 }),
      readAt: ago({ d: 3 }),
    },
    {
      id: 'm10',
      conversationId: 'c_hana',
      senderId: ME,
      body: 'Looks great. decreaseKey is exactly what I needed.',
      sentAt: ago({ d: 2 }),
      readAt: ago({ d: 2 }),
    },
  ],
};

/** What the inbox shows for a message. */
export function previewOf({ id, senderId, body, code, repo, image }: Message): MessagePreview {
  const type = code ? 'code' : repo ? 'repo' : image ? 'image' : 'text';
  return { id, senderId, type, text: body };
}

function conversation(id: string, participant: User, isTyping = false): Conversation {
  const messages = messagesByConversation[id] ?? [];
  const lastMessage = messages[messages.length - 1];
  if (!lastMessage) throw new Error(`Mock conversation ${id} has no messages`);
  return {
    id,
    participant,
    lastMessage: previewOf(lastMessage),
    unreadCount: messages.filter((m) => m.senderId !== ME && !m.readAt).length,
    updatedAt: lastMessage.sentAt,
    isTyping,
  };
}

/** Most recent first. */
export const conversations: readonly Conversation[] = [
  conversation('c_priya', priya, true),
  conversation('c_mara', mara),
  conversation('c_jonas', jonas),
  conversation('c_hana', hana),
];
