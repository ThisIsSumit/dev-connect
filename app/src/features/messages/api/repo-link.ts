import type { MessageContent } from '@/lib/chat';
import type { Repo } from '@/lib/types';

export type RepoLookup = (owner: string, name: string) => Promise<Repo>;

const LOOKUP_TIMEOUT_MS = 5_000;

/**
 * A link to a repository's front page. Links to an issue, a file or a pull request stay links: a
 * card would lose what they point at.
 */
const REPO_LINK =
  /(?:^|[\s(])((?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38})\/([A-Za-z0-9._-]{1,100}))\/?(?=[),!?]*(?:\s|$))/i;

/** First parts of github.com addresses that aren't people or organisations. */
const NOT_OWNERS = new Set(['topics', 'orgs', 'sponsors', 'settings', 'marketplace', 'features']);

export type RepoLink = { owner: string; name: string; link: string };

export function findRepoLink(text: string): RepoLink | null {
  const [, link, owner, rawName] = REPO_LINK.exec(text) ?? [];
  // A sentence can end right after the link.
  const name = rawName?.replace(/\.+$/, '').replace(/\.git$/i, '');
  if (!link || !owner || !name || NOT_OWNERS.has(owner.toLowerCase())) return null;
  return { owner, name, link };
}

/** The text without the link, if it's at either end. In mid-sentence the link has to stay. */
function caption(text: string, link: string): string {
  const trimmed = text.trim();
  const withoutSlash = trimmed.replace(/\/$/, '');
  if (withoutSlash.endsWith(link)) return withoutSlash.slice(0, -link.length).trim();
  if (trimmed.startsWith(link)) return trimmed.slice(link.length).replace(/^\//, '').trim();
  return trimmed;
}

/** Text with a repository link in it, as a repository card. Unchanged if it can't be looked up. */
export async function withRepoCard(
  content: Extract<MessageContent, { type: 'text' }>,
  lookup: RepoLookup,
): Promise<MessageContent> {
  const found = findRepoLink(content.text);
  if (!found) return content;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const repo = await Promise.race([
      lookup(found.owner, found.name),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('Too slow')), LOOKUP_TIMEOUT_MS);
      }),
    ]);
    return { type: 'repo', repo, text: caption(content.text, found.link) };
  } catch {
    return content;
  } finally {
    clearTimeout(timer);
  }
}
