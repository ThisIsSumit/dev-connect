import { doc, onSnapshot, Timestamp } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import type { StatusDoc } from '@/lib/chat';
import { getChatDb } from '@/lib/chat/firestore';
import { reportStatus } from '@/lib/chat/presence';

import type { Presence } from './types';

const HEARTBEAT_MS = 2 * 60_000;
/** Online without a sign of life for this long means the app was killed or lost its connection. */
const ONLINE_FOR_MS = 5 * 60_000;

/** Keeps your status up to date: online while the app is in the foreground. */
export function useReportPresence(): void {
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const follow = (state: string | null | undefined) => {
      clearInterval(timer);
      const active = state === 'active';
      void reportStatus(active);
      if (active) timer = setInterval(() => void reportStatus(true), HEARTBEAT_MS);
    };
    follow(AppState.currentState);
    const subscription = AppState.addEventListener('change', follow);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);
}

const UNKNOWN: Presence = { online: false };

/** Whether someone has the app open, live. */
export function useLivePresence(uid: string | undefined): Presence {
  const [seen, setSeen] = useState<{ uid: string; presence: Presence }>();

  useEffect(() => {
    const db = uid ? getChatDb() : null;
    if (!uid || !db) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = onSnapshot(
      doc(db, 'status', uid),
      (snapshot) => {
        clearTimeout(timer);
        const status = snapshot.data({ serverTimestamps: 'estimate' }) as StatusDoc | undefined;
        const at = status?.lastSeen instanceof Timestamp ? status.lastSeen.toMillis() : undefined;
        const lastSeen = at === undefined ? undefined : new Date(at).toISOString();
        const left = status?.online && at !== undefined ? at + ONLINE_FOR_MS - Date.now() : 0;
        setSeen({ uid, presence: { online: left > 0, lastSeen } });
        if (left > 0) {
          timer = setTimeout(() => setSeen({ uid, presence: { online: false, lastSeen } }), left);
        }
      },
      () => setSeen({ uid, presence: UNKNOWN }),
    );
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [uid]);

  // Rows are reused for other people; don't show the last one's dot meanwhile.
  return seen && seen.uid === uid ? seen.presence : UNKNOWN;
}
