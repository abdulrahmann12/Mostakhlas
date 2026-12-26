import assert from 'node:assert/strict';
import test from 'node:test';
import { addUser, pool, signIn } from './setup.ts';

await addUser('owner@x.test', 'ADMIN');
const b = await signIn('owner@x.test');

const samples = { '/clients': { name: 'سامي' }, '/parties': { name: 'أشرف', type: 'CONTRACTOR' }, '/work-items': { name: 'زجاج', nameEn: 'Glass' }, '/categories': { name: 'ضيافة' } };
for (const [path, values] of Object.entries(samples)) test('add, edit, search and delete: ' + path, async () => {
  const made = await b.post(path, values);
  assert.equal(made.status, 201); assert.equal(made.body.name, values.name);
  assert.equal((await b.post(path, values)).body.fields.name, 'duplicate');
  assert.equal((await b.post(path, { ...values, name: '   ' })).body.fields.name, 'required');
  assert.equal((await b.post(path, { ...values, name: 'x'.repeat(500) })).body.fields.name, 'too_long');
  const url = `${path}/${made.body.id}`, edited = await b.put(url, { ...values, name: 'اسم تاني', version: 1 });
  assert.equal(edited.body.version, 2);
  assert.equal((await b.put(url, { ...values, name: 'متأخر', version: 1 })).body.code, 'stale');
  assert.equal((await b.get(`${path}?q=${encodeURIComponent('تاني')}`)).body.total, 1);
  assert.equal((await b.del(url)).body.result, 'deleted'); assert.equal((await b.del(url)).status, 404);
});
test('search and duplicates ignore Arabic spelling differences', async () => {
  await b.post('/parties', { name: 'أحمد حمزة', type: 'SUPPLIER', phone: '٠١٠٠٥٥٥١٢٣٤' });
  assert.equal((await b.get('/parties?q=' + encodeURIComponent('احمد حمزه'))).body.total, 1);
  assert.equal((await b.get('/parties?q=0100555')).body.total, 1, 'Arabic digits are stored as 0-9');
  assert.equal((await b.post('/parties', { name: 'احمد حمزه', type: 'SUPPLIER' })).body.fields.name, 'duplicate');
  assert.equal((await b.post('/parties', { name: 'احمد حمزه', type: 'CONTRACTOR' })).status, 201);
  assert.equal((await b.get('/parties?type=SUPPLIER')).body.total, 1);
  assert.equal((await b.post('/parties', { name: 'y', type: 'ALIEN', phone: 'abc' })).body.fields.phone, 'invalid_phone');
});
test('a used record is archived and can be restored', async () => {
  const parent = (await b.post('/work-items', { name: 'تشطيبات' })).body, child = (await b.post('/work-items', { name: 'سيراميك', parentId: parent.id })).body;
  assert.equal((await b.del('/work-items/' + parent.id)).body.result, 'archived');
  assert.equal((await b.get('/work-items?archived=true')).body.total, 1);
  assert.equal((await b.post('/work-items', { name: 'بورسلين', parentId: parent.id })).body.fields.parentId, 'parent_invalid', 'archived records cannot be chosen');
  assert.equal((await b.put('/work-items/' + child.id, { name: 'سيراميك وبورسلين', parentId: parent.id, version: 1 })).status, 200, 'a child of an archived item can still be edited');
  const other = (await b.get('/work-items?q=' + encodeURIComponent('رخام'))).body.items[0];
  await b.put('/work-items/' + child.id, { name: 'سيراميك وبورسلين', parentId: other.id, version: 2 });
  assert.deepEqual((await b.get('/activity?pageSize=1')).body.items[0].changes, { parentId: ['تشطيبات', 'رخام'] }, 'the log keeps names');
  await b.put('/work-items/' + child.id, { name: 'سيراميك وبورسلين', parentId: null, version: 3 });
  await pool.query('UPDATE work_items SET parent_id = $1 WHERE id = $2', [parent.id, child.id]);
  assert.equal((await b.post(`/work-items/${parent.id}/restore`)).status, 204);
  assert.equal((await b.post('/work-items', { name: 'حفيد', parentId: child.id })).body.fields.parentId, 'parent_invalid');
  const now = (await b.get('/work-items?q=' + encodeURIComponent('تشطيبات'))).body.items[0];
  assert.equal((await b.put('/work-items/' + parent.id, { name: 'تشطيبات', parentId: parent.id, version: now.version })).body.fields.parentId, 'parent_invalid');
});
test('odd input is refused cleanly', async () => {
  for (const id of ['abc', '-1', '99999999999999']) assert.equal((await b.del('/clients/' + id)).status, 404);
  assert.equal((await b.get('/clients?page=0')).status, 422); assert.equal((await b.get('/clients?q=%25%27;--')).body.total, 0);
  const made = await b.post('/clients', { name: 'عادي', id: 999, version: 50, archived_at: 'now' });
  assert.equal(made.body.version, 1); assert.notEqual(made.body.id, 999);
  assert.equal((await pool.query("SELECT count(*)::int n FROM admin_categories")).rows[0].n, 10);
});
