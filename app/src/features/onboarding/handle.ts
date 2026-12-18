/**
 * Handle rules, mirroring server/src/lib/handles.ts (the server has the final word):
 * 3-30 of a-z, 0-9, `_` and `.`, starting with a letter or digit, no trailing or doubled dots.
 */
export const HANDLE_MIN_LENGTH = 3;
export const HANDLE_MAX_LENGTH = 30;

/** Reported as unavailable by the server; mock mode needs its own copy. */
export const RESERVED_HANDLES: ReadonlySet<string> = new Set([
  'about',
  'admin',
  'administrator',
  'api',
  'devconnect',
  'discover',
  'edit',
  'feed',
  'help',
  'jobs',
  'login',
  'me',
  'messages',
  'mod',
  'moderator',
  'new',
  'notifications',
  'null',
  'official',
  'onboarding',
  'root',
  'search',
  'security',
  'settings',
  'signin',
  'signup',
  'staff',
  'suggestions',
  'support',
  'system',
  'team',
  'undefined',
  'www',
]);

/** What the field keeps as the user types: no leading @, lowercase. */
export function normalizeHandleInput(text: string): string {
  return text.replace(/^@+/, '').toLowerCase();
}

/**
 * The first rule `handle` breaks. While typing (`final: false`) the ones the next keystroke may
 * fix (too short, trailing dot, empty) stay quiet.
 */
export function validateHandle(handle: string, { final }: { final: boolean }): string | undefined {
  if (!handle) return final ? 'Choose a handle.' : undefined;
  if (!/^[a-z0-9_.]+$/.test(handle)) return 'Use lowercase letters, numbers, dots and underscores.';
  if (!/^[a-z0-9]/.test(handle)) return 'Start with a letter or number.';
  if (handle.includes('..')) return "Dots can't be next to each other.";
  if (handle.length > HANDLE_MAX_LENGTH) {
    return `Keep it to ${HANDLE_MAX_LENGTH} characters or fewer.`;
  }
  if (!final) return undefined;
  if (handle.length < HANDLE_MIN_LENGTH) return `Use at least ${HANDLE_MIN_LENGTH} characters.`;
  if (handle.endsWith('.')) return "Don't end with a dot.";
  return undefined;
}

export function isValidHandle(handle: string): boolean {
  return validateHandle(handle, { final: true }) === undefined;
}

/**
 * A first guess from the account: "Ada Lovelace" → "adalovelace", else the email's local part.
 * Empty when neither makes a valid handle.
 */
export function suggestHandle(name: string | null, email: string | null): string {
  const candidates = [name ?? '', email?.split('@')[0] ?? ''];
  for (const raw of candidates) {
    const handle = raw
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9_.]/g, '')
      .replace(/\.{2,}/g, '.')
      .replace(/^[^a-z0-9]+/, '')
      .slice(0, HANDLE_MAX_LENGTH)
      .replace(/\.+$/, '');
    if (isValidHandle(handle)) return handle;
  }
  return '';
}
