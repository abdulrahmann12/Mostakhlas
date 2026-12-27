// Reads what the database is and whether it is ready. Changes nothing.
import pg from 'pg';
import { config } from '../core/config.ts';

const client = new pg.Client({ ssl: config.databaseSsl, connectionTimeoutMillis: 15_000 });
try {
  await client.connect();
  await client.query('BEGIN READ ONLY');
  const [about] = (await client.query(`SELECT current_setting('server_version') AS version, pg_size_pretty(pg_database_size(current_database())) AS size, has_schema_privilege('public', 'CREATE') AS "canCreate", to_regclass('public.schema_migrations') IS NOT NULL AS ours`)).rows;
  const tables = (await client.query(`SELECT schemaname || '.' || tablename AS name FROM pg_tables WHERE schemaname NOT IN ('pg_catalog', 'information_schema') ORDER BY 1`)).rows.map((r) => r.name as string);
  const updates = about.ours ? (await client.query('SELECT name FROM public.schema_migrations ORDER BY 1')).rows.map((r) => r.name as string) : [];
  await client.query('ROLLBACK');
  console.log(`PostgreSQL ${about.version}, ${about.size}, ${config.databaseSsl ? 'encrypted' : 'not encrypted'}`);
  console.log(about.canCreate ? 'This user can create tables' : 'This user can NOT create tables');
  console.log(!tables.length ? 'The database is empty' : about.ours ? `Ours: ${tables.length} tables, last update ${updates.at(-1) ?? 'none'}` : `Has ${tables.length} tables that are not ours:\n  ${tables.join('\n  ')}`);
} catch (error) {
  console.error(`Could not read the database: ${(error as Error).message}`);
  process.exitCode = 1;
} finally { await client.end().catch(() => {}); }
