import fs from 'node:fs/promises';
import pg from 'pg';
import { config } from './config.ts';

const folder = new URL('../../migrations/', import.meta.url);

/** Runs the SQL files that have not run yet, each in its own transaction. Safe to run twice or from two places at once. */
export async function migrate(options: pg.ClientConfig = {}): Promise<string[]> {
  const client = new pg.Client({ ssl: config.databaseSsl, ...options });
  await client.connect();
  const done: string[] = [];
  try {
    await client.query('SELECT pg_advisory_lock(727274)');
    const existing = await client.query(`SELECT to_regclass('public.schema_migrations') IS NOT NULL AS ours, (SELECT count(*)::int FROM pg_tables WHERE schemaname = 'public') AS tables`);
    if (!existing.rows[0].ours && existing.rows[0].tables > 0) throw new Error('This database already has tables that are not ours. Nothing was changed.');
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, at timestamptz NOT NULL DEFAULT now())');
    const ran = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    for (const name of (await fs.readdir(folder)).filter((f) => f.endsWith('.sql')).sort()) {
      if (ran.has(name)) continue;
      await client.query('BEGIN');
      try {
        await client.query(await fs.readFile(new URL(name, folder), 'utf8'));
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
        await client.query('COMMIT');
      } catch (error) { await client.query('ROLLBACK'); throw new Error(`Migration ${name} failed`, { cause: error }); }
      done.push(name);
    }
  } finally { await client.end(); }
  return done;
}
