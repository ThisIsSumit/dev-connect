import { useEffect, useState } from 'react';

import { setTyping } from '@/lib/chat';
import { getChatDb } from '@/lib/chat/firestore';

import type { TypingReporter } from './types';

/** Typing stops this long after the last key. */
const IDLE_MS = 3_000;
/** While typing goes on, it's reported again this often… */
const REPORT_EVERY_MS = 7_000;
/** …so a report older than this is from an app that was closed before it could clear it. */
const VALID_FOR_MS = 10_000;

/** Reports typing for one conversation. Nothing is written before the conversation exists. */
export function createTypingReporter(
  chatId: string,
  uid: string,
): TypingReporter & { stop: () => void } {
  let reportedAt = 0;
  let idle: ReturnType<typeof setTimeout> | undefined;

  const report = (typing: boolean) => {
    const db = getChatDb();
    // Best effort: a lost "typing…" isn't worth telling anyone about.
    if (db) setTyping(db, chatId, uid, typing).catch(() => undefined);
  };
  const stop = () => {
    clearTimeout(idle);
    if (reportedAt) report(false);
    reportedAt = 0;
  };
  return {
    changed: (text) => {
      if (!text.trim()) return stop();
      clearTimeout(idle);
      idle = setTimeout(stop, IDLE_MS);
      const now = Date.now();
      if (now - reportedAt < REPORT_EVERY_MS) return;
      reportedAt = now;
      report(true);
    },
    sent: () => {
      clearTimeout(idle);
      reportedAt = 0;
    },
    stop,
  };
}

const isOld = (typingAt: number) => Date.now() - typingAt >= VALID_FOR_MS;

/** Whether someone who last reported typing at `typingAt` still is. */
export function useIsTyping(typingAt: number | undefined): boolean {
  const [over, setOver] = useState(() => (typingAt && isOld(typingAt) ? typingAt : undefined));

  useEffect(() => {
    if (!typingAt) return;
    const left = Math.min(VALID_FOR_MS, typingAt + VALID_FOR_MS - Date.now());
    const timer = setTimeout(() => setOver(typingAt), Math.max(0, left));
    return () => clearTimeout(timer);
  }, [typingAt]);

  return typingAt !== undefined && typingAt !== over;
}
