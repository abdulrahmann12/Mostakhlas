import type { SQL } from 'drizzle-orm';
import { sql } from './db.ts';

/** Piasters to a numeric(14,2) value, and back. Both are exact. */
export const toMoney = (piasters: number) => sql`(${piasters}::numeric / 100)`;
export const toPiasters = (value: SQL) => sql`((${value}) * 100)::float8`;
/** Nothing after this date. null means no limit. */
export const upTo = (column: SQL, until: string | null) => (until === null ? sql`true` : sql`${column} <= ${until}::date`);
/** The date in Cairo, whatever the server's own time zone is. */
export const TODAY = sql`(now() AT TIME ZONE 'Africa/Cairo')::date`;
