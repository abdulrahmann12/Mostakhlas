import { drizzle } from 'drizzle-orm/node-postgres';
import { type SQL, sql } from 'drizzle-orm';
import pg from 'pg';
import { config } from './config.ts';
import { logError } from './log.ts';

export { sql };
export const pool = new pg.Pool({ max: 10, connectionTimeoutMillis: 10_000, ssl: config.databaseSsl, ...(config.vercel && { idleTimeoutMillis: 5000 }) });
pool.on('error', (error) => logError('Database connection lost', error));

const root = drizzle(pool);
/** The pool or an open transaction. Functions that write take one, so several writes succeed or fail together. */
export type Db = Pick<typeof root, 'execute' | 'transaction'>;
export const db: Db = root;

export async function many<T>(on: Db, query: SQL): Promise<T[]> {
  return (await on.execute(query)).rows as T[];
}
export async function one<T>(on: Db, query: SQL): Promise<T | null> {
  return (await many<T>(on, query))[0] ?? null;
}

/** The PostgreSQL error behind a failed query, if there is one. */
export function pgError(error: unknown): { code: string; constraint?: string } | null {
  for (let e = error as { code?: unknown; cause?: unknown; constraint?: string } | undefined; e; e = e.cause as typeof e)
    if (typeof e.code === 'string' && /^[0-9A-Z]{5}$/.test(e.code)) return { code: e.code, constraint: e.constraint };
  return null;
}
/** PERIOD_CLOSED is our own: raised by the trigger that protects closed quarters. */
export const DUPLICATE = '23505', STILL_USED = '23503', PERIOD_CLOSED = 'MP001';
