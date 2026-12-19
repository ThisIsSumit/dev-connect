/**
 * Typed mock data for development and /storybook. Swap these for API calls (TanStack Query) later;
 * the shapes match `@/lib/types`.
 */
import type { Conversation, User } from '@/lib/types';

import { conversations, messagesByConversation, type MockMessage } from './conversations';
import { users } from './users';

export { commentsForPost } from './comments';
export { conversations, messagesByConversation, previewOf } from './conversations';
export { mockFollowers, mockFollowing, mockFollows } from './follows';
export { jobs } from './jobs';
export { notifications } from './notifications';
export { getContributions } from './contributions';
export { allRepos, posts, repos, snippets } from './posts';
export { matchesPerson, mockSearch, mockTagCounts } from './search';
export { followSuggestions } from './suggestions';
export { trendingTags } from './tags';
export * from './users';

export function getUserByHandle(handle: string): User | undefined {
  return users.find((u) => u.handle === handle);
}

export function getConversation(id: string): Conversation | undefined {
  return conversations.find((c) => c.id === id);
}

export function getMessages(conversationId: string): readonly MockMessage[] {
  return messagesByConversation[conversationId] ?? [];
}
