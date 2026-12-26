import assert from 'node:assert/strict';
import test from 'node:test';
import { Browser, PASSWORD, addUser, migrate, pool, signIn } from './setup.ts';

await addUser('owner@x.test', 'ADMIN');

test('sign in, session and sign out', async () => {
  const b = new Browser();
  assert.equal((await b.get('/auth/me')).status, 401);
  assert.deepEqual((await b.post('/auth/login', { email: 'nope', password: '' })).body.fields, { email: 'invalid_email', password: 'required' });
  const r = await b.post('/auth/login', { email: ' OWNER@x.test ', password: PASSWORD });
  assert.equal(r.status, 200); assert.match(r.cookie, /HttpOnly/i); assert.match(r.cookie, /SameSite=Lax/i);
  assert.ok(r.body.permissions.includes('roles.edit')); assert.ok(!JSON.stringify(r.body).includes('scrypt'));
  const old = b.cookie;
  await b.post('/auth/logout'); b.cookie = old;
  assert.equal((await b.get('/auth/me')).status, 401, 'the old cookie no longer works');
});
test('wrong password and unknown email look the same, then lock, also under parallel guesses', async () => {
  await addUser('target@x.test', 'ENGINEER');
  const guess = (email: string) => new Browser().post('/auth/login', { email, password: 'wrong-password' });
  const [a, b] = [await guess('target@x.test'), await guess('ghost@x.test')];
  assert.deepEqual([a.status, a.body], [b.status, b.body]); assert.equal(a.body.code, 'bad_credentials');
  const many = await Promise.all(Array.from({ length: 10 }, () => guess('target@x.test')));
  assert.equal(many.filter((r) => r.status === 401).length, 4);
  assert.equal((await new Browser().post('/auth/login', { email: 'target@x.test', password: PASSWORD })).status, 429);
  await signIn('owner@x.test');
});
test('first sign in must change the password; changing it ends other sessions', async () => {
  await addUser('new@x.test', 'ADMIN', true);
  const b = await signIn('new@x.test'), other = await signIn('new@x.test');
  assert.equal((await b.get('/clients')).body.code, 'password_change_required');
  const change = (current: string, next: string, confirm = next) => b.post('/auth/password', { current, next, confirm });
  assert.equal((await change('bad', 'a-new-long-password')).body.fields.current, 'password_wrong');
  assert.equal((await change(PASSWORD, 'short')).body.fields.next, 'password_short');
  assert.equal((await change(PASSWORD, 'a-new-long-password', 'x')).body.fields.confirm, 'password_mismatch');
  assert.equal((await change(PASSWORD, PASSWORD)).body.fields.next, 'password_same');
  assert.equal((await change(PASSWORD, 'a-new-long-password')).status, 200);
  assert.equal((await b.get('/clients')).status, 200); assert.equal((await other.get('/auth/me')).status, 401);
});
test('requests from another site are refused', async () => {
  const b = await signIn('owner@x.test');
  assert.equal((await b.send('POST', '/clients', { name: 'x' }, { origin: 'https://evil.test' })).body.code, 'bad_origin');
});
test('migrations run once and refuse a database with other tables', async () => {
  assert.deepEqual(await migrate(), []);
  await pool.query('CREATE SCHEMA other');
  await pool.query('ALTER TABLE schema_migrations SET SCHEMA other');
  await assert.rejects(migrate(), /not ours/);
  await pool.query('ALTER TABLE other.schema_migrations SET SCHEMA public');
});
