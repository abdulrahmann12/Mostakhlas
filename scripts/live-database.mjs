import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

/** Stops the build when the new site could not work: settings are missing, the database cannot be reached, or its tables are older than the code. Reads only. */
export async function checkLiveDatabase(ssl = { rejectUnauthorized: true }) {
  const missing = ['PGHOST', 'PGDATABASE', 'PGUSER', 'PGPASSWORD'].filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`Add these in Vercel, under Settings, Environment Variables: ${missing.join(', ')}`);
  const client = new pg.Client({ ssl, connectionTimeoutMillis: 15_000 });
  try { await client.connect(); } catch (error) { throw new Error(`The database cannot be reached. Check PGHOST (the public name), the password, and that remote access is on. ${error.message}`); }
  try {
    const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    const waiting = fs.readdirSync(path.resolve(import.meta.dirname, '../apps/api/migrations')).filter((name) => name.endsWith('.sql') && !done.has(name));
    if (waiting.length) throw new Error(`Run "npm run live:migrate" first. Waiting: ${waiting.join(', ')}`);
  } finally { await client.end(); }
}
