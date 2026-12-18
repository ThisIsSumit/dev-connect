import { type SQL, sql, type Table } from 'drizzle-orm';

/**
 * `"table"."column"`, spelled out. Drizzle leaves columns unqualified in a single-table select, so
 * in a correlated subquery a bare "id" binds to the subquery's own table: in
 * `(select count(*) from comments where post_id = id)` it means comments.id, not posts.id.
 * `column` is the database name (snake_case).
 */
export const qualified = (table: Table, column: string): SQL =>
  sql`${table}.${sql.identifier(column)}`;
