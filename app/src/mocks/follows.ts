import type { User } from '@/lib/types';

import { ada, currentUser, hana, jonas, kofi, lea, mara, priya, tomas, users } from './users';

/**
 * Who each mock person follows, by handle, most recent first. The signed-in user's side comes from
 * `isFollowing` on the mock users instead, so it can't disagree with the Follow buttons.
 */
export const mockFollows: Readonly<Record<string, readonly User[]>> = {
  [ada.handle]: [currentUser, mara, kofi],
  [priya.handle]: [currentUser, hana, mara, lea],
  [mara.handle]: [ada, currentUser, tomas, kofi],
  [jonas.handle]: [currentUser, lea, priya],
  [lea.handle]: [tomas, mara, currentUser],
  [tomas.handle]: [kofi, mara],
  [hana.handle]: [priya, currentUser, lea],
  [kofi.handle]: [currentUser, tomas, ada],
};

type IsFollowing = (user: User) => boolean;

/**
 * The people `handle` follows. `me` is the signed-in user, whose follows are whoever `isFollowing`
 * says right now.
 */
export function mockFollowing(
  handle: string,
  me: User | undefined,
  isFollowing: IsFollowing,
): readonly User[] {
  if (handle === me?.handle) return users.filter((u) => u.id !== me.id && isFollowing(u));
  return mockFollows[handle] ?? [];
}

/** The people who follow `handle`, starting with you if you do. */
export function mockFollowers(
  handle: string,
  me: User | undefined,
  isFollowing: IsFollowing,
): readonly User[] {
  const followers = users.filter((u) => mockFollows[u.handle]?.some((f) => f.handle === handle));
  const user = users.find((u) => u.handle === handle);
  return me && user && user.id !== me.id && isFollowing(user) ? [me, ...followers] : followers;
}
