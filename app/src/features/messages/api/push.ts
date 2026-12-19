import { useEffect } from 'react';

import { api, USE_MOCKS } from '@/lib/api';
import { setOpenChat } from '@/lib/push';
import { useAuthStore } from '@/lib/stores/auth';

// What the API needs to push messages. Chat is in Firestore, which it can't read by itself.

const live = !USE_MOCKS.messages && !USE_MOCKS.notifications;

/** The API forgets an open chat after 75 seconds, in case the app was closed without saying so. */
const REPEAT_MS = 30_000;

/** Best effort: at worst a push is missed, or one too many is sent. */
async function tell(request: () => Promise<void>): Promise<boolean> {
  if (!live || !useAuthStore.getState().user) return false;
  try {
    await request();
    return true;
  } catch (error) {
    if (__DEV__) console.warn('Telling the API about a chat failed', error);
    return false;
  }
}

/** Has a message you sent pushed to the other person. Saying it twice pushes it once. */
export const announceSent = (conversationId: string, messageId: string) =>
  tell(() => api.post<void>(`/messages/${conversationId}/sent`, { messageId }));

/** Says you have this chat open for as long as it's on screen, so its messages don't push to you. */
export function useReportOpenChat(id: string, visible: boolean): void {
  useEffect(() => {
    if (!visible) return;
    setOpenChat(id);
    const report = () => void tell(() => api.put<void>(`/messages/${id}/open`));
    report();
    const timer = setInterval(report, REPEAT_MS);
    return () => {
      clearInterval(timer);
      setOpenChat(null);
      void tell(() => api.delete<void>(`/messages/${id}/open`));
    };
  }, [id, visible]);
}

/** What the API was last told, so listening again doesn't repeat it. */
let saved: string | undefined;

/** Keeps the API's copy of your muted chats the same as Firestore's, so they don't push. */
export async function saveMutedChats(uid: string, muted: readonly string[]): Promise<void> {
  const list = `${uid}:${[...muted].sort().join()}`;
  if (saved === list) return;
  saved = list;
  const done = await tell(() => api.put<void>('/messages/muted', { conversationIds: muted }));
  if (!done && saved === list) saved = undefined;
}
