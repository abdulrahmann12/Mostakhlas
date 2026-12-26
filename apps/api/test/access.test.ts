import assert from 'node:assert/strict';
import test from 'node:test';
import { Browser, addUser, db, pool, signIn, sql } from './setup.ts';

const ownerId = await addUser('owner@x.test', 'ADMIN');
await addUser('acc@x.test', 'ACCOUNTANT'); await addUser('eng@x.test', 'ENGINEER');
const [owner, accountant, engineer] = await Promise.all([signIn('owner@x.test'), signIn('acc@x.test'), signIn('eng@x.test')]);
const roleId = async (key: string) => (await pool.query('SELECT id FROM roles WHERE key = $1', [key])).rows[0].id as number;
const role = (nameEn: string, permissions: string[]) => ({ nameAr: 'دور ' + nameEn, nameEn, permissions });
const user = (email: string, id: number, more = {}) => ({ name: 'A person', email, roleId: id, locale: 'en', isActive: true, ...more });

test('every endpoint is closed without a session and follows the role', async () => {
  const paths = ['/users', '/roles', '/activity', '/clients', '/parties', '/work-items', '/categories'];
  const statuses = (b: Browser) => Promise.all(paths.map(async (p) => (await b.get(p)).status));
  assert.deepEqual(await statuses(new Browser()), paths.map(() => 401));
  assert.deepEqual(await statuses(owner), paths.map(() => 200));
  assert.deepEqual(await statuses(accountant), [403, 403, 200, 200, 200, 200, 200]);
  assert.deepEqual(await statuses(engineer), [403, 403, 403, 403, 403, 200, 403]);
  for (const p of paths.slice(3)) for (const [m, u] of [['POST', p], ['PUT', p + '/1'], ['DELETE', p + '/1'], ['POST', p + '/1/restore']] as const) assert.equal((await engineer.send(m, u, {})).status, 403, m + u);
  assert.equal((await owner.get('/nothing')).status, 404);
});
test('custom role: created, used at once, protected while in use', async () => {
  const made = await owner.post('/roles', role('Clerk', ['clients.edit']));
  assert.equal(made.status, 201);
  const saved = (await owner.get('/roles')).body.find((r: any) => r.id === made.body.id);
  assert.deepEqual(saved.permissions, ['clients.view', 'clients.edit'], 'view comes with edit');
  assert.equal((await owner.post('/roles', { ...role('clerk', ['clients.view']), nameAr: 'اسم آخر' })).body.fields.nameEn, 'duplicate');
  assert.equal((await owner.post('/roles', role('Bad', ['everything.all']))).body.fields.permissions, 'permission_unknown');
  assert.equal((await owner.post('/roles', role('None', []))).body.fields.permissions, 'required');
  const u = await owner.post('/users', user('clerk@x.test', made.body.id));
  const clerk = await signIn('clerk@x.test', u.body.temporaryPassword);
  await clerk.post('/auth/password', { current: u.body.temporaryPassword, next: 'my-own-password', confirm: 'my-own-password' });
  assert.equal((await clerk.get('/clients')).status, 200); assert.equal((await clerk.post('/clients', { name: 'x' })).status, 403);
  assert.equal((await owner.put('/roles/' + made.body.id, { ...role('Clerk', ['clients.create']), version: 1 })).status, 204);
  assert.equal((await clerk.post('/clients', { name: 'x' })).status, 201, 'a changed role applies to people already signed in');
  assert.equal((await owner.put('/roles/' + made.body.id, { ...role('Clerk', ['clients.view']), version: 1 })).body.code, 'stale');
  assert.equal((await owner.del('/roles/' + made.body.id)).body.code, 'role_in_use');
});
test('nobody can give themselves or others more access than they have', async () => {
  const made = await owner.post('/roles', role('People manager', ['users.edit', 'users.create', 'roles.edit', 'roles.create', 'roles.delete']));
  const u = await owner.post('/users', user('hr@x.test', made.body.id));
  const hr = await signIn('hr@x.test', u.body.temporaryPassword);
  await hr.post('/auth/password', { current: u.body.temporaryPassword, next: 'my-own-password', confirm: 'my-own-password' });
  const admin = await roleId('ADMIN'), acc = await roleId('ACCOUNTANT');
  assert.equal((await hr.post('/users', user('evil@x.test', admin))).status, 403);
  assert.equal((await hr.post('/users', user('evil@x.test', acc))).status, 403);
  assert.equal((await hr.put('/users/' + ownerId, { ...user('owner@x.test', made.body.id), version: 1 })).status, 403);
  assert.equal((await hr.post(`/users/${ownerId}/reset-password`)).status, 403);
  assert.equal((await hr.post('/roles', role('Sneaky', ['clients.view']))).status, 403);
  assert.equal((await hr.put('/roles/' + acc, { ...role('Accountant', ['users.view']), version: 1 })).status, 403);
  assert.equal((await hr.post('/users', user('ok@x.test', made.body.id))).status, 201);
});
test('the admin role and the last admin are protected', async () => {
  const admin = await roleId('ADMIN'), eng = await roleId('ENGINEER');
  assert.equal((await owner.put('/roles/' + admin, { ...role('x', ['clients.view']), version: 1 })).body.code, 'role_system');
  assert.equal((await owner.del('/roles/' + eng)).body.code, 'role_system');
  assert.equal((await owner.put('/users/' + ownerId, { ...user('owner@x.test', eng), version: 1 })).body.code, 'own_account');
  const second = await addUser('second@x.test', 'ADMIN'), other = await signIn('second@x.test');
  const demote = (b: Browser, id: number, email: string) => b.put('/users/' + id, { ...user(email, eng), version: 1 });
  const both = await Promise.all([demote(owner, second, 'second@x.test'), demote(other, ownerId, 'owner@x.test')]);
  const left = await db.execute(sql`SELECT count(*)::int AS n FROM users u JOIN roles r ON r.id = u.role_id WHERE r.is_admin AND u.is_active`);
  assert.equal(left.rows[0]!.n, 1, 'one admin remains: ' + both.map((r) => r.status));
  await pool.query('UPDATE users SET role_id = $1 WHERE id = $2', [admin, ownerId]);
});
test('stopping a user signs them out; duplicate email and unknown role are refused', async () => {
  const id = await addUser('leaver@x.test', 'ENGINEER'), b = await signIn('leaver@x.test'), eng = await roleId('ENGINEER');
  assert.equal((await owner.put('/users/' + id, { ...user('leaver@x.test', eng, { isActive: false }), version: 1 })).status, 204);
  assert.equal((await b.get('/work-items')).status, 401); await assert.rejects(signIn('leaver@x.test'));
  assert.equal((await owner.post('/users', user('Acc@x.test', eng))).body.fields.email, 'duplicate');
  assert.equal((await owner.post('/users', user('z@x.test', 9999))).body.fields.roleId, 'invalid');
});
test('the activity log records changes without passwords and cannot be rewritten', async () => {
  const log = (await owner.get('/activity?pageSize=200')).body.items;
  assert.ok(log.some((e: any) => e.entity === 'roles' && e.action === 'update' && e.changes.permissions));
  assert.ok(!/scrypt|password_hash|temporary/.test(JSON.stringify(log)));
  await assert.rejects(pool.query('DELETE FROM audit_log'), /append only/);
});
test('a person who renames themselves leaves a trace', async () => {
  await accountant.put('/auth/me', { name: 'New Name', locale: 'en' });
  assert.deepEqual((await owner.get('/activity?pageSize=1')).body.items[0].changes, { name: ['acc@x.test', 'New Name'], locale: ['ar', 'en'] });
  await accountant.put('/auth/me', { name: 'New Name', locale: 'ar' });
  assert.equal((await owner.get('/activity?pageSize=1')).body.items[0].changes.name[1], 'New Name');
});
