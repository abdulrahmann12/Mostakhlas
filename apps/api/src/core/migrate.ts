import fs from 'node:fs/promises';
import pg from 'pg';
import { config } from './config.ts';

const folder = new URL('../../migrations/', import.meta.url);

const OURS = `SELECT to_regclass('public.schema_migrations') IS NOT NULL AS ours, (SELECT count(*)::int FROM pg_tables WHERE schemaname = 'public') AS tables`;

/**
 * Runs the SQL files that have not run yet, each in its own transaction. Safe to run twice or from two places at once.
 * The lock belongs to the transaction, not the connection: hosted databases often share connections between transactions.
 */
export async function migrate(options: pg.ClientConfig = {}): Promise<string[]> {
  const client = new pg.Client({ ssl: config.databaseSsl, ...options });
  await client.connect();
  const done: string[] = [];
  const alone = async <T>(work: () => Promise<T>): Promise<T> => {
    await client.query('BEGIN');
    try {
      await client.query('SELECT pg_advisory_xact_lock(727274)');
      const result = await work();
      await client.query('COMMIT');
      return result;
    } catch (error) { await client.query('ROLLBACK'); throw error; }
  };
  try {
    await alone(async () => {
      const { ours, tables } = (await client.query(OURS)).rows[0];
      if (!ours && tables > 0) throw new Error('This database already has tables that are not ours. Nothing was changed.');
      await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, at timestamptz NOT NULL DEFAULT now())');
    });
    for (const name of (await fs.readdir(folder)).filter((f) => f.endsWith('.sql')).sort()) {
      const ran = await alone(async () => {
        if ((await client.query('SELECT 1 FROM schema_migrations WHERE name = $1', [name])).rowCount) return false;
        await client.query(await fs.readFile(new URL(name, folder), 'utf8'));
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
        return true;
      }).catch((error) => { throw new Error(`Migration ${name} failed`, { cause: error }); });
      if (ran) done.push(name);
    }
  } finally { await client.end(); }
  return done;
}
