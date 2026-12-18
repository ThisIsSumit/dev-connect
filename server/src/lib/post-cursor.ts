import { type AnyColumn, type SQL, sql } from 'drizzle-orm';

import { posts } from '../db/schema/index.js';
import { badRequest } from './errors.js';

/**
 * Where a post sits in newest-first order: its exact `created_at` (ISO, UTC, microseconds as
 * Postgres stores them) and its id, which breaks ties. Lists page by "older than the last key".
 */
export interface PostKey {
  at: string;
  id: string;
}

/** Sorts after every real id, so `{ at, id: MAX_UUID }` means "everything at `at` or older". */
export const MAX_UUID = 'ffffffff-ffff-ffff-ffff-ffffffffffff';

const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.(\d{1,6}))?Z$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isExactTimestamp = (value: string) =>
  ISO.test(value) && !Number.isNaN(Date.parse(value));

/** A timestamptz column as text with all six fractional digits; a JS Date would drop the last three. */
export const exactTimestamp = (column: AnyColumn) =>
  sql<string>`to_char(${column} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/** A post's `created_at`, exactly. */
export const exactCreatedAt = exactTimestamp(posts.createdAt);

/** Newest first, as every feed sorts. */
export const newestFirst = [sql`${posts.createdAt} desc`, sql`${posts.id} desc`] as const;

/** Posts strictly after `key` in newest-first order. A row comparison, so the (…, created_at, id) indexes serve it. */
export const olderThan = (key: PostKey): SQL =>
  sql`(${posts.createdAt}, ${posts.id}) < (${key.at}::timestamptz, ${key.id}::uuid)`;

/** Microseconds since the epoch: Redis sorted-set scores (exact below 2^53, so until year 2255). */
export function keyMicros(at: string): number {
  const match = ISO.exec(at);
  if (!match) throw new Error(`Not an exact timestamp: ${at}`);
  const seconds = Date.parse(at.replace(/\.\d+Z$/, 'Z'));
  return seconds * 1000 + Number((match[1] ?? '').padEnd(6, '0'));
}

/** The inverse of keyMicros. */
export function microsToIso(micros: number): string {
  const ms = Math.floor(micros / 1000);
  const fraction = String(micros - Math.floor(micros / 1_000_000) * 1_000_000).padStart(6, '0');
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, `.${fraction}Z`);
}

/** Orders keys newest first: positive when `a` comes after `b`. */
export function compareKeys(a: PostKey, b: PostKey): number {
  const byTime = keyMicros(b.at) - keyMicros(a.at);
  if (byTime !== 0) return byTime;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

/** Also pages comments and bookmarks: any list keyed by an exact timestamp and a uuid. */
export function encodePostCursor(key: PostKey): string {
  return Buffer.from(`${key.at}|${key.id}`).toString('base64url');
}

/** 400 INVALID_CURSOR for anything encodePostCursor didn't make. Millisecond cursors still parse. */
export function decodePostCursor(cursor: string): PostKey {
  const [at = '', id = ''] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  if (!UUID.test(id) || !isExactTimestamp(at)) throw invalidCursor();
  return { at, id: id.toLowerCase() };
}

export const invalidCursor = () =>
  badRequest('That cursor is not valid. Start from the first page.', 'INVALID_CURSOR');
