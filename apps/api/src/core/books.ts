import { type Db, one, sql } from './db.ts';

/** The same number as in the trigger that protects closed quarters. */
const BOOKS = 727276;
/** The last closed day, or null. Waits for a closing that is running, and holds off the next one until this database transaction ends.
 *  Call it before locking anything else, so two people cannot wait for each other. */
export async function closedUntil(on: Db): Promise<string | null> {
  await on.execute(sql`SELECT pg_advisory_xact_lock_shared(${BOOKS})`);
  return (await one<{ ends: string | null }>(on, sql`SELECT max(ends)::text AS ends FROM closed_quarters`))!.ends;
}
/** Only for closing and reopening: nobody else posts until it is done. */
export const lockBooks = (on: Db) => on.execute(sql`SELECT pg_advisory_xact_lock(${BOOKS})`);
export const inClosed = (closed: string | null, date: string | undefined): boolean => closed !== null && date !== undefined && date <= closed;
