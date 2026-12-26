import assert from 'node:assert/strict';
import test from 'node:test';
import { addUser, base, pool } from '../../api/test/setup.ts';
import { open } from './browser.ts';

await addUser('one@x.test', 'ADMIN'); await addUser('two@x.test', 'ADMIN');
const people = async () => { const both = await Promise.all([open(), open()]); await Promise.all([both[0].signIn('one@x.test'), both[1].signIn('two@x.test')]); return both; };

test('two people edit one client: the second is told, opens it again, and saves', async () => {
  await pool.query("INSERT INTO clients (name) VALUES ('مشترك')");
  const [a, b] = await people();
  for (const ui of [a, b]) { await ui.goto('/clients'); await ui.click('تعديل: مشترك'); }
  await a.fill('phone', '01001112222'); await a.click('حفظ', 'dialog'); await a.closed();
  await b.fill('notes', 'ملاحظة'); await b.click('حفظ', 'dialog'); await b.sees(/حد تاني عدّل/, 'dialog');
  await b.click('إغلاق', 'dialog'); await b.click('اقفل من غير حفظ'); await b.closed();
  await b.click('تعديل: مشترك'); assert.equal(await b.page.$eval('[name=phone]', (e) => (e as HTMLInputElement).value), '01001112222');
  await b.fill('notes', 'ملاحظة'); await b.click('حفظ', 'dialog'); await b.closed();
  assert.deepEqual((await pool.query('SELECT phone, notes FROM clients')).rows, [{ phone: '01001112222', notes: 'ملاحظة' }]);
});
test('a role that changed while open is not overwritten, even after the page reloads its data', async () => {
  const [a, b] = await people(), id = (await pool.query("SELECT id FROM roles WHERE key = 'ENGINEER'")).rows[0].id;
  await a.goto('/roles/' + id); await b.goto('/roles/' + id);
  await a.page.click('[aria-label="العملاء: عرض"]'); await a.click('حفظ', 'form'); await a.sees(/تم الحفظ/);
  await b.page.click('[aria-label="المستخدمين: عرض"]');
  const reloaded = b.page.waitForResponse((r) => r.url() === base + '/api/roles', { timeout: 25_000 });
  await new Promise((r) => setTimeout(r, 15_500)); await b.page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); }); await reloaded; await b.idle();
  await b.click('حفظ', 'form'); await b.sees(/حد تاني عدّل/);
  assert.deepEqual((await pool.query('SELECT permissions FROM roles WHERE id = $1', [id])).rows[0].permissions, ['ownProjects.view', 'ownProjects.create', 'clients.view', 'workItems.view']);
});
test('a session that ended while a form is open leads to sign in', async () => {
  const [a] = await people(); await a.goto('/clients'); await a.click('عميل جديد', '.page-head'); await a.fill('name', 'x');
  await pool.query('DELETE FROM sessions'); await a.click('حفظ', 'dialog'); await a.sees(/اكتب بريدك/);
});
test('an item under an archived one can be renamed', async () => {
  await pool.query("INSERT INTO work_items (name, parent_id) SELECT 'أسلاك', id FROM work_items WHERE name = 'كهرباء'"); await pool.query("UPDATE work_items SET archived_at = now() WHERE name = 'كهرباء'");
  const [a] = await people(); await a.goto('/work-items'); await a.sees(/أسلاك[\s\S]*كهرباء/, 'table'); await a.click('أسلاك', 'table'); await a.fill('name', 'أسلاك ومفاتيح'); await a.click('حفظ', 'dialog'); await a.closed(); await a.sees(/أسلاك ومفاتيح/, 'table');
});
