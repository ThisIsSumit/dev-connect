import { sql as drizzleSql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../src/db/client.js';
import { qualified } from '../src/db/qualified.js';
import { likes, posts, users } from '../src/db/schema/index.js';
import { commentCount, countOf } from '../src/services/posts.service.js';

// Drizzle leaves columns unqualified in a single-table select, so a bare "id" inside a subquery
// on comments meant comments.id and every comment count came out 0. These pin the qualified SQL.
describe('count subqueries', () => {
  it('compare the outer post id by table name', () => {
    const { sql } = db
      .select({ c: commentCount, l: countOf(likes) })
      .from(posts)
      .toSQL();
    expect(sql).toContain('from "comments" where "comments"."post_id" = "posts"."id"');
    expect(sql).toContain('from "likes" where "likes"."post_id" = "posts"."id"');
    expect(sql).not.toMatch(/= "id"/);
  });

  it('qualified() names the table and the column', () => {
    const { sql } = db
      .select({ id: users.id })
      .from(users)
      .where(drizzleSql`${qualified(users, 'followers_count')} > 0`)
      .toSQL();
    expect(sql).toContain('"users"."followers_count" > 0');
  });
});
