/** More than this in one post or comment is spam: the rest aren't told. */
export const MAX_MENTIONS = 20;

// "@name" on its own: not an email address, not the scope of a package (@types/node) and not part
// of a path. Handles are 2 to 30 characters (users_handle_format).
const MENTION = /(?<![\p{L}\p{N}_.@/-])@([a-z0-9_.]{2,30})(?![\p{L}\p{N}_/-])/giu;

/** The handles a text mentions, lowercase, each once. They may not exist. */
export function mentionedHandles(text: string): string[] {
  // In `code` an @ is a decorator or a package.
  const prose = text.replace(/`[^`]*`/g, ' ');
  const handles = [...prose.matchAll(MENTION)]
    // "thanks @priya." ends a sentence, not the handle.
    .map(([, handle = '']) => handle.toLowerCase().replace(/\.+$/, ''))
    .filter((handle) => handle.length >= 2);
  return [...new Set(handles)].slice(0, MAX_MENTIONS);
}
