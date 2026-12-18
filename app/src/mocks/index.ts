/**
 * Typed mock data for development and /storybook. Swap these for API calls (TanStack Query) later;
 * the shapes match `@/lib/types`.
 */
import type { Conversation, Message, User } from '@/lib/types';

import { conversations, messagesByConversation } from './conversations';
import { users } from './users';

export { commentsForPost } from './comments';
export { conversations, messagesByConversation } from './conversations';
export { mockFollowers, mockFollowing, mockFollows } from './follows';
export { jobs } from './jobs';
export { notifications } from './notifications';
export { getContributions } from './contributions';
export { allRepos, posts, repos, snippets } from './posts';
export { trendingStacks } from './stacks';
export { followSuggestions } from './suggestions';
export * from './users';

export function getUserByHandle(handle: string): User | undefined {
  return users.find((u) => u.handle === handle);
}

export function getConversation(id: string): Conversation | undefined {
  return conversations.find((c) => c.id === id);
}

export function getMessages(conversationId: string): readonly Message[] {
  return messagesByConversation[conversationId] ?? [];
}
