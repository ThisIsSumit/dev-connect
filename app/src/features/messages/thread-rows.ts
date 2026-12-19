import { formatDay, formatTime } from '@/lib/format';
import type { Message } from '@/lib/types';
import { chat } from '@/theme';

/** Space above a row: more when the other person starts talking. */
export type RowGap = 'group' | 'same';

export type ThreadRow =
  | { type: 'message'; key: string; message: Message; mine: boolean; gap: RowGap }
  /** "Today, 10:24". */
  | { type: 'time'; key: string; label: string }
  /** "Seen 10:31", under your message when it's the newest. */
  | { type: 'receipt'; key: string; label: string }
  /** "Not sent", with Retry and Delete. */
  | { type: 'unsent'; key: string; message: Message }
  | { type: 'typing'; key: string };

export type ThreadRowsInput = {
  /** Oldest first. */
  messages: readonly Message[];
  myId: string;
  isTyping: boolean;
  seenAt?: string;
  /** More messages to load above these. */
  hasOlder: boolean;
};

function startsNewTime(message: Message, previous: Message): boolean {
  const at = new Date(message.sentAt);
  const before = new Date(previous.sentAt);
  return (
    at.getTime() - before.getTime() >= chat.timeGapMs || at.toDateString() !== before.toDateString()
  );
}

function receipt(message: Message, seenAt: string | undefined): string {
  if (message.delivery === 'sending') return 'Sending…';
  if (!seenAt || seenAt < message.sentAt) return 'Sent';
  const day = formatDay(seenAt);
  return day === 'Today' ? `Seen ${formatTime(seenAt)}` : `Seen ${day}, ${formatTime(seenAt)}`;
}

/** The rows of a thread, oldest first. */
export function threadRows(input: ThreadRowsInput): ThreadRow[] {
  const { messages, myId, isTyping, seenAt, hasOlder } = input;
  const rows: ThreadRow[] = [];
  messages.forEach((message, i) => {
    const previous = messages[i - 1];
    const mine = message.senderId === myId;
    const newTime = previous ? startsNewTime(message, previous) : !hasOlder;
    if (newTime) {
      const label = `${formatDay(message.sentAt)}, ${formatTime(message.sentAt)}`;
      rows.push({ type: 'time', key: `time_${message.id}`, label });
    }
    const sameGroup = !newTime && previous?.senderId === message.senderId;
    rows.push({
      type: 'message',
      key: message.id,
      message,
      mine,
      gap: newTime || sameGroup ? 'same' : 'group',
    });
    if (message.delivery === 'failed') {
      rows.push({ type: 'unsent', key: `unsent_${message.id}`, message });
    } else if (mine && i === messages.length - 1) {
      rows.push({ type: 'receipt', key: 'receipt', label: receipt(message, seenAt) });
    }
  });
  if (isTyping) rows.push({ type: 'typing', key: 'typing' });
  return rows;
}
