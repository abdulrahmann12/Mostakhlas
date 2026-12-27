// The newest errors, last one at the bottom. Usage: npm run live:errors -- 50
import { db, many, pool, sql } from '../core/db.ts';

const rows = await many<{ at: Date; place: string; detail: string }>(db, sql`SELECT * FROM (SELECT id, at, place, detail FROM error_log ORDER BY id DESC LIMIT ${Number(process.argv[2]) || 20}) e ORDER BY id`);
console.log(rows.length ? rows.map((e) => `${new Date(e.at).toISOString()} ${e.place}\n${e.detail}`).join('\n\n') : 'No errors');
await pool.end();
