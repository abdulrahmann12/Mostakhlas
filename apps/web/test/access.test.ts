import assert from 'node:assert/strict';
import test from 'node:test';
import { PASSWORD, addUser } from '../../api/test/setup.ts';
import { open } from './browser.ts';

await addUser('owner@x.test', 'ADMIN'); await addUser('eng@x.test', 'ENGINEER'); await addUser('fresh@x.test', 'ACCOUNTANT', true);

test('sign in shows field errors, then a wrong password, then opens', async () => {
  const ui = await open(); await ui.goto('/'); await ui.shot('login-ar');
  await ui.click('دخول', 'form'); await ui.sees(/الخانة دي مطلوبة/);
  await ui.fill('email', 'owner@x.test'); await ui.fill('password', 'wrong'); await ui.click('دخول', 'form'); await ui.sees(/البريد أو كلمة السر غلط/);
  await ui.signIn('owner@x.test'); await ui.sees(/آخر النشاط/); await ui.shot('home-ar');
  await ui.click('English'); await ui.sees(/Latest activity/); assert.equal(await ui.page.$eval('html', (e) => e.dir), 'ltr'); await ui.shot('home-en');
  await ui.page.reload(); await ui.sees(/Latest activity/);
  await ui.click('Sign out'); await ui.sees(/Enter your email/); await ui.goto('/users'); await ui.sees(/Enter your email/);
  assert.deepEqual(ui.problems, []);
});
test('a temporary password must be replaced first', async () => {
  const ui = await open(1280, 'en'); await ui.signIn('fresh@x.test'); await ui.sees(/اختار كلمة سر جديدة/); // the account's own language wins
  await ui.goto('/clients'); await ui.sees(/اختار كلمة سر جديدة/);
  await ui.fill('current', PASSWORD); await ui.fill('next', 'short'); await ui.fill('confirm', 'x'); await ui.click('تغيير كلمة السر', 'form'); await ui.sees(/لازم 10 حروف/);
  await ui.fill('next', 'my-own-password'); await ui.fill('confirm', 'my-own-password'); await ui.click('تغيير كلمة السر', 'form'); await ui.sees(/عميل جديد/);
  assert.deepEqual(ui.problems, []);
});
test('admin adds a role and a user; the user sees only that', async () => {
  const ui = await open(1280, 'ar'); await ui.signIn('owner@x.test'); await ui.goto('/account'); await ui.click('Arabic', 'form'); await ui.click('Save', 'form'); await ui.sees(/حسابي/); await ui.click('الإنجليزية', 'form'); await ui.click('حفظ', 'form'); await ui.sees(/My account/); await ui.shot('account-en');
  await ui.goto('/roles'); await ui.sees(/Accountant/); await ui.shot('roles-en');
  await ui.click('New role'); await ui.click('Save', 'form'); await ui.sees(/This field is required/);
  await ui.fill('nameAr', 'مدخل بيانات'); await ui.fill('nameEn', 'Data entry'); await ui.page.click('[aria-label="Clients: Add"]');
  assert.ok(await ui.page.$eval('[aria-label="Clients: View"]', (e) => (e as HTMLInputElement).checked), 'view is ticked with add'); await ui.shot('role-en');
  await ui.click('Save', 'form'); await ui.sees(/Data entry/);
  await ui.goto('/users'); await ui.click('New user'); await ui.fill('name', 'Mona'); await ui.fill('email', 'mona@x.test');
  await ui.page.select('[name=roleId]', await ui.page.waitForFunction(() => [...document.querySelectorAll<HTMLOptionElement>('[name=roleId] option')].find((o) => o.text === 'Data entry')?.value).then((h) => h.jsonValue() as Promise<string>)); await ui.shot('user-form-en');
  await ui.click('Save', 'dialog'); await ui.sees(/Send this password/); await ui.shot('user-password-en');
  const temporary = await ui.text('dialog code'); await ui.click('Done'); await ui.sees(/Waiting for first sign in/); await ui.shot('users-en');
  const mona = await open(); await mona.signIn('mona@x.test', temporary); await mona.fill('current', temporary); await mona.fill('next', 'my-own-password'); await mona.fill('confirm', 'my-own-password'); await mona.click('Change password', 'form');
  await mona.sees(/Good/); assert.equal((await mona.page.$$('nav a')).length, 2); await mona.goto('/users'); await mona.sees(/do not have permission/);
  assert.deepEqual([...ui.problems, ...mona.problems], []);
});
test('an engineer sees no buttons they cannot use', async () => {
  const ui = await open(); await ui.signIn('eng@x.test'); await ui.goto('/work-items'); await ui.sees(/مباني/);
  assert.doesNotMatch(await ui.text('main'), /بند جديد|الأرشيف/); assert.equal((await ui.page.$$('.row-actions')).length, 0); assert.deepEqual(ui.problems, []);
});
test('a screen that breaks shows a way back, and the error reaches the server', async () => {
  const ui = await open(); await ui.signIn('owner@x.test'); const sent: string[] = [];
  await ui.page.setRequestInterception(true);
  ui.page.on('request', (r) => { if (r.url().includes('/browser-errors')) sent.push(r.postData() ?? ''); void (r.url().includes('/api/clients') ? r.respond({ status: 200, contentType: 'application/json', body: '{"items":[null],"total":1}' }) : r.continue()); });
  await ui.page.goto(ui.page.url() + 'clients'); await ui.sees(/حصل فيها عطل|stopped working/); await ui.sees(/افتح الصفحة تاني|Reload the page/); await ui.shot('broken'); assert.ok(sent.length >= 1 && /"page":"\/clients"/.test(sent[0]!));
});
