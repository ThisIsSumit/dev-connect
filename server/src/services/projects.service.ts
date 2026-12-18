import { asc, desc, eq } from 'drizzle-orm';

import { db } from '../db/client.js';
import { projects } from '../db/schema/index.js';
import type { Repo } from '../db/schema/posts.js';

/** A user's projects as the app's `Repo`s: pinned first, then most starred. */
export async function listProjects(user: { id: string; handle: string }): Promise<Repo[]> {
  const rows = await db
    .select()
    .from(projects)
    .where(eq(projects.userId, user.id))
    .orderBy(desc(projects.pinned), desc(projects.stars), asc(projects.name));
  return rows.map((p) => ({
    owner: user.handle,
    name: p.name,
    ...(p.description ? { description: p.description } : {}),
    ...(p.language ? { language: p.language } : {}),
    stars: p.stars,
    ...(p.license ? { license: p.license } : {}),
    ...(p.pinned ? { pinned: true } : {}),
  }));
}
