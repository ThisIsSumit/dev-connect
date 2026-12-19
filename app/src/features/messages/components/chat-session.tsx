import { USE_MOCKS } from '@/lib/api';

import { useLiveChatSession } from '../api/live-inbox';

/**
 * Keeps chat connected while someone is signed in with a profile: their conversations (for the
 * inbox and the tab badge) and their online status. Draws nothing. Mounted by the root layout.
 */
export function ChatSession() {
  return USE_MOCKS.messages ? null : <LiveSession />;
}

function LiveSession() {
  useLiveChatSession();
  return null;
}
