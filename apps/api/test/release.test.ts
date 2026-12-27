import assert from 'node:assert/strict';
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { describe } from '../src/core/log.ts';
import { PASSWORD, addUser, firstUsers, pool } from './setup.ts';

// The package runs far from the project, so nothing it needs can be missing from it.
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'release-')), site = 'https://example.test', port = 20_000 + (process.pid % 20_000), base = `http://127.0.0.1:${port}`;
let server: ChildProcess | undefined;
after(async () => { if (server && server.exitCode === null) { const gone = new Promise((r) => server!.once('exit', r)); server.kill(); await gone; } fs.rmSync(folder, { recursive: true, force: true }); });
execFileSync(process.execPath, ['scripts/release.mjs', folder]);
const run = (more: Record<string, string>) => spawn(process.execPath, ['server.mjs'], { cwd: folder, env: { ...process.env, NODE_ENV: 'production', PORT: String(port), TRUST_PROXY: '1', APP_ORIGIN: site, ...more } });

test('the package does not start without the settings a live site needs', async () => {
  const p = run({ APP_ORIGIN: 'http://example.test/' }); let said = ''; p.stderr!.on('data', (d) => { said += d; });
  assert.equal(await new Promise((r) => p.once('exit', r)), 1); assert.match(said, /APP_ORIGIN must be/); assert.match(fs.readFileSync(path.join(folder, 'logs/errors.log'), 'utf8'), /APP_ORIGIN/);
});
test('the package runs as a live site: pages, sign in, add, edit, delete, errors', async () => {
  await addUser('owner@x.test', 'ADMIN'); server = run({});
  for (let i = 0; ; i++) { if (await fetch(base + '/api/health').then((r) => r.ok, () => false)) break; assert.ok(i < 100, 'it did not start'); await new Promise((r) => setTimeout(r, 100)); }
  const page = await fetch(base + '/projects/5'), html = await page.text(); assert.match(html, /مستخلص/); assert.ok(page.headers.get('strict-transport-security')); assert.equal(page.headers.get('x-robots-tag'), 'noindex');
  assert.equal((await fetch(base + html.match(/src="(\/assets\/[^"]+)"/)![1])).status, 200);
  for (const hidden of ['/web.config', '/server.mjs', '/logs/errors.log']) assert.match(await (await fetch(base + hidden)).text(), /<div id="root">/, hidden + ' is not given out');
  let cookie = '';
  const send = (method: string, to: string, body?: object, origin = site) => fetch(base + '/api' + to, { method, headers: { 'content-type': 'application/json', origin, cookie }, body: body && JSON.stringify(body) });
  assert.equal((await send('POST', '/auth/login', { email: 'owner@x.test', password: 'wrong password' })).status, 401);
  assert.equal((await send('POST', '/auth/login', { email: 'owner@x.test', password: PASSWORD }, 'https://other.test')).status, 403, 'another site is refused');
  const login = await send('POST', '/auth/login', { email: 'owner@x.test', password: PASSWORD }), set = login.headers.getSetCookie().at(-1)!; assert.equal(login.status, 200); assert.match(set, /^__Host-session=.*HttpOnly; Secure; SameSite=Lax/); 
  assert.equal((await send('POST', '/browser-errors', { message: 'x', stack: '', page: '/' })).status, 401, 'only signed-in people write to the file'); cookie = set.split(';')[0]!;
  const made = await send('POST', '/clients', { name: 'عميل' }), { id } = await made.json() as { id: number }; assert.equal(made.status, 201);
  assert.equal((await send('DELETE', '/clients/' + id)).status < 300, true);
  assert.equal((await send('PUT', '/auth/me', { name: 'مالك', locale: 'en' })).status, 200);
  assert.equal((await send('POST', '/browser-errors', { message: 'a screen broke', stack: 'Error\n    at Page (index.js:1:2)', page: '/reports' })).status, 204);
  assert.match(fs.readFileSync(path.join(folder, 'logs/errors.log'), 'utf8'), /BROWSER \/reports user \d+\na screen broke\n\s+at Page/);
});
test('the package for Vercel: pages, sign in from its own address only, and errors kept in the database', async () => {
  execFileSync(process.execPath, ['scripts/vercel.mjs']);
  const out = path.resolve('.vercel/output'), { routes } = JSON.parse(fs.readFileSync(out + '/config.json', 'utf8')) as { routes: { src?: string; dest?: string; handle?: string; status?: number; headers?: Record<string, string>; continue?: boolean }[] };
  const place = path.join(folder, 'vercel'); fs.cpSync(out + '/functions/api.func', place, { recursive: true });
  // Does what Vercel does: follows the routes, and calls the function with the address as it was asked for.
  fs.writeFileSync(path.join(place, 'host.mjs'), `import http from 'node:http';import fs from 'node:fs';import app from './index.mjs';const routes=${JSON.stringify(routes)},root=${JSON.stringify(out + '/static')};
http.createServer((q,s)=>{const at=q.url.split('?')[0];for(const r of routes){if(r.handle){if(at!=='/'&&fs.existsSync(root+at)){return s.end(fs.readFileSync(root+at))}continue}if(!new RegExp('^'+r.src+'$').test(at))continue;for(const[k,v]of Object.entries(r.headers??{}))s.setHeader(k,v);if(r.continue)continue;if(r.status){s.statusCode=r.status;return s.end()}if(r.dest==='/api'){q.headers['x-forwarded-proto']='https';q.headers['x-forwarded-for']='203.0.113.9';return app(q,s)}return s.end(fs.readFileSync(root+r.dest))}}).listen(${port + 1},'127.0.0.1')`);
  const host = spawn(process.execPath, ['host.mjs'], { cwd: place, env: { ...process.env, PGHOST: 'localhost', APP_ORIGIN: '', NODE_ENV: '', TRUST_PROXY: '' }, stdio: 'inherit' }), at = `http://127.0.0.1:${port + 1}`;
  try {
    for (let i = 0; ; i++) { if (await fetch(at + '/api/health').then((r) => r.ok, () => false)) break; assert.ok(i < 100, 'it did not start'); await new Promise((r) => setTimeout(r, 100)); }
    const page = await fetch(at + '/projects/5'), html = await page.text(); assert.match(html, /مستخلص/); assert.match(page.headers.get('content-security-policy')!, /default-src 'self'/);
    assert.match((await fetch(at + html.match(/src="(\/assets\/[^"]+)"/)![1])).headers.get('cache-control')!, /immutable/); assert.equal((await fetch(at + '/assets/old.js')).status, 404);
    const login = (origin: string) => fetch(at + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify({ email: 'owner@x.test', password: PASSWORD }) });
    assert.equal((await login('https://other.test')).status, 403); const ok = await login(`https://127.0.0.1:${port + 1}`); assert.equal(ok.status, 200);
    const cookie = ok.headers.getSetCookie().at(-1)!; assert.match(cookie, /^__Host-session=.*Secure/); assert.equal((await fetch(at + '/api/nothing?x=1')).status, 404);
    await fetch(at + '/api/browser-errors', { method: 'POST', headers: { 'content-type': 'application/json', origin: `https://127.0.0.1:${port + 1}`, cookie: cookie.split(';')[0]! }, body: JSON.stringify({ message: 'broke on Vercel', stack: '', page: '/reports' }) });
    assert.match((await pool.query('SELECT place || detail AS e FROM error_log ORDER BY id DESC LIMIT 1')).rows[0].e, /BROWSER \/reports user \d+broke on Vercel/); assert.ok(!fs.existsSync(path.join(place, 'logs')));
  } finally { const gone = new Promise((r) => host.once('exit', r)); host.kill(); await gone; }
});
test('the Vercel build stops when the site could not work', async () => {
  const { checkLiveDatabase } = await import('../../../scripts/live-database.mjs' as string) as { checkLiveDatabase(ssl: false): Promise<void> }, password = process.env.PGPASSWORD!;
  await checkLiveDatabase(false);
  delete process.env.PGPASSWORD; await assert.rejects(checkLiveDatabase(false), /PGPASSWORD/); process.env.PGPASSWORD = 'wrong'; await assert.rejects(checkLiveDatabase(false), /cannot be reached/); process.env.PGPASSWORD = password;
  const { rows: [last] } = await pool.query('DELETE FROM schema_migrations WHERE name = (SELECT max(name) FROM schema_migrations) RETURNING name'); await assert.rejects(checkLiveDatabase(false), new RegExp(last.name)); await pool.query('INSERT INTO schema_migrations (name) VALUES ($1)', [last.name]);
});
test('a new database has one admin, who must choose a new password', () => { assert.deepEqual(firstUsers, [{ email: 'admin@mostakhlas.local', must_change_password: true, key: 'ADMIN' }]); });
test('the error file does not hold the values of a failed query', () => {
  const inside = Object.assign(new Error('relation does not exist'), { code: '42P01' }), outside = new Error('Failed query: select $1\nparams: SECRET', { cause: inside });
  assert.match(describe(outside), /^relation does not exist \[42P01\]\n\s+at /); assert.doesNotMatch(describe(outside), /SECRET|params/);
});
