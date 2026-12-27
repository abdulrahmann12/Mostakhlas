import { db, sql } from './db.ts';
import { describe, logError } from './log.ts';

const KEEP = 1000;
/** Keeps an error where it can be read later, whatever the hosting: `npm run live:errors`. Never waits long, and never fails itself. */
export async function recordError(place: string, error: unknown): Promise<void> {
  logError(place, error);
  const save = db.execute(sql`WITH added AS (INSERT INTO error_log (place, detail) VALUES (${place.slice(0, 300)}, ${describe(error).slice(0, 5000)}) RETURNING id) DELETE FROM error_log WHERE id <= (SELECT id FROM added) - ${KEEP}`);
  await Promise.race([save, new Promise((done) => setTimeout(done, 2000).unref())]).catch((e) => logError('Could not keep the error', e));
}
