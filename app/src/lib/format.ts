/** 999 → "999", 1234 → "1.2k", 12_345 → "12k", 1_250_000 → "1.3M". */
export function formatCount(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000)
    return trimZero(n < 10_000 ? (n / 1000).toFixed(1) : Math.round(n / 1000)) + 'k';
  return trimZero(n < 10_000_000 ? (n / 1_000_000).toFixed(1) : Math.round(n / 1_000_000)) + 'M';
}

const WHOLE_NUMBER = new Intl.NumberFormat('en');

/** 2418 → "2,418". For profile stats, which the design shows in full. */
export function formatNumber(n: number): string {
  return WHOLE_NUMBER.format(n);
}

function trimZero(v: string | number): string {
  return String(v).replace(/\.0$/, '');
}

const SHORT_DATE = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' });

/** Compact feed timestamp: "now", "5m", "3h", "2d", "3w", then "Mar 4". */
export function formatRelativeTime(date: Date | string | number, now: number = Date.now()): string {
  const then = new Date(date).getTime();
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 60) return 'now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  if (days < 28) return `${Math.floor(days / 7)}w`;
  return SHORT_DATE.format(then);
}

const WEEKDAY = new Intl.DateTimeFormat('en', { weekday: 'long' });

const pad = (n: number) => String(n).padStart(2, '0');
const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0);
const DAY_MS = 86_400_000;

/** "10:24", in the device's time zone. */
export function formatTime(date: Date | string | number): string {
  const d = new Date(date);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The day for a chat: "Today", "Yesterday", "Monday" within a week, then "Mar 4". */
export function formatDay(date: Date | string | number, now: number = Date.now()): string {
  const then = new Date(date).getTime();
  // Rounded, because a day is 23 or 25 hours long when the clocks change.
  const days = Math.round((startOfDay(now) - startOfDay(then)) / DAY_MS);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return days < 7 ? WEEKDAY.format(then) : SHORT_DATE.format(then);
}

/** "Last seen just now", "Last seen 5m ago", "Last seen Mar 4". */
export function formatLastSeen(date: Date | string | number, now: number = Date.now()): string {
  const ago = formatRelativeTime(date, now);
  if (ago === 'now') return 'Last seen just now';
  return /^\d+[mhdw]$/.test(ago) ? `Last seen ${ago} ago` : `Last seen ${ago}`;
}

const CURRENCY_SYMBOL: Readonly<Record<string, string>> = { USD: '$', EUR: '€', GBP: '£' };

/** { min: 95000, max: 125000, currency: 'EUR' } → "€95k–125k". */
export function formatSalary(salary: { min: number; max: number; currency: string }): string {
  const symbol = CURRENCY_SYMBOL[salary.currency] ?? `${salary.currency} `;
  const k = (n: number) => `${Math.round(n / 1000)}k`;
  return `${symbol}${k(salary.min)}–${k(salary.max)}`;
}

const MONTH_YEAR = new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric' });

/** "Joined Mar 2025". */
export function formatJoined(date: Date | string | number): string {
  return `Joined ${MONTH_YEAR.format(new Date(date))}`;
}
