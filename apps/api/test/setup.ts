// Each test file gets its own new database, so files can run at the same time.
import { randomBytes } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after } from 'node:test';
import pg from 'pg';

if (!['localhost', '127.0.0.1'].includes(process.env.PGHOST ?? '')) throw new Error('Tests only run against a local database');
const name = 'test_' + randomBytes(6).toString('hex');
const main = new pg.Client(); // the database named in .env
await main.connect();
await main.query(`CREATE DATABASE ${name}`);
process.env.PGDATABASE = name;

const { migrate } = await import('../src/core/migrate.ts');
await migrate();
const { pool, db, sql } = await import('../src/core/db.ts');
const { app } = await import('../src/app.ts');
const { hashPassword } = await import('../src/features/auth/passwords.ts');
export { db, sql, pool, migrate };
/** What the last migration adds. Each test makes its own people, so the list starts empty. */
export const firstUsers = (await pool.query('SELECT u.email, u.must_change_password, r.key FROM users u JOIN roles r ON r.id = u.role_id')).rows;
await pool.query('DELETE FROM users');

/** The day the system believes it is: always the same one, so tests do not fail on another day. Only a test database can do this. */
export const clock = { today: '' };
export async function setToday(date: string): Promise<void> {
  clock.today = date;
  await pool.query(`CREATE OR REPLACE FUNCTION business_today() RETURNS date LANGUAGE sql STABLE AS $$ SELECT '${date}'::date $$`);
}
await setToday('2026-12-27');

const server: Server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
export const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
after(async () => { pool.removeAllListeners('error').on('error', () => {}); server.closeAllConnections(); server.close(); await pool.end(); await main.query(`DROP DATABASE ${name} WITH (FORCE)`); await main.end(); });

export const PASSWORD = 'correct horse battery';
const hash = await hashPassword(PASSWORD);
export async function addUser(email: string, role: string, mustChange = false): Promise<number> {
  const r = await pool.query(`INSERT INTO users (name, email, password_hash, role_id, must_change_password) SELECT $1, $1, $2, id, $4 FROM roles WHERE key = $3 RETURNING id`, [email, hash, role, mustChange]);
  return r.rows[0].id;
}
export interface Reply { status: number; body: any; cookie: string }
export class Browser {
  cookie = '';
  async send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Reply> {
    const res = await fetch(base + '/api' + path, { method, headers: { 'content-type': 'application/json', cookie: this.cookie, ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.getSetCookie().at(-1);
    if (set) this.cookie = set.split(';')[0]!;
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, cookie: set ?? '' };
  }
  get(path: string) { return this.send('GET', path); }
  post(path: string, body: unknown = {}) { return this.send('POST', path, body); }
  put(path: string, body: unknown) { return this.send('PUT', path, body); }
  del(path: string) { return this.send('DELETE', path); }
}
export async function signIn(email: string, password = PASSWORD): Promise<Browser> {
  const b = new Browser(), r = await b.post('/auth/login', { email, password });
  if (r.status !== 200) throw new Error(`login ${r.status} ${JSON.stringify(r.body)}`);
  return b;
}
