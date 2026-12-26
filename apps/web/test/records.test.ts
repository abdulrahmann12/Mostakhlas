import assert from 'node:assert/strict';
import test from 'node:test';
import { addUser } from '../../api/test/setup.ts';
import { open } from './browser.ts';

await addUser('owner@x.test', 'ADMIN'); await addUser('phone@x.test', 'ADMIN');

test('add, edit, search, archive and restore', async () => {
  const ui = await open(); await ui.signIn('owner@x.test');
  await ui.goto('/clients'); await ui.sees(/لسه مفيش عملاء/); await ui.shot('clients-empty');
  await ui.click('عميل جديد', '.page-head'); await ui.fill('phone', 'abc'); await ui.click('حفظ', 'dialog'); await ui.sees(/الخانة دي مطلوبة[\s\S]*رقم التليفون مش صحيح/, 'dialog'); await ui.shot('client-errors');
  await ui.page.keyboard.press('Escape'); await ui.sees(/لسه متحفظتش/, 'dialog'); await ui.click('كمّل تعديل');
  await ui.fill('name', 'عميل تجريبي'); await ui.fill('phone', '0100 555 1234'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/عميل تجريبي/, 'table');
  await ui.click('عميل جديد', '.page-head'); await ui.fill('name', 'عميل تجريبى'); await ui.click('حفظ', 'dialog'); await ui.sees(/موجود قبل كده/, 'dialog');
  await ui.click('إلغاء', 'dialog'); await ui.closed();
  await ui.click('عميل تجريبي', 'table'); await ui.fill('name', 'اسم جديد'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/اسم جديد/, 'table');
  await ui.click('حذف: اسم جديد'); await ui.click('حذف', 'dialog'); await ui.closed(); await ui.sees(/لسه مفيش عملاء/);
  await ui.goto('/parties?type=SUPPLIER'); await ui.click('إضافة جديد', '.page-head'); await ui.fill('name', 'مورد تجريبي'); await ui.shot('party-form'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/مورد تجريبي/, 'table');
  await ui.goto('/work-items'); await ui.click('بند جديد', '.page-head'); await ui.fill('name', 'أسلاك'); await ui.page.waitForFunction(() => document.querySelectorAll('[name=parentId] option').length > 5);
  await ui.page.select('[name=parentId]', await ui.page.$$eval('[name=parentId] option', (o) => (o as HTMLOptionElement[]).find((x) => x.text === 'كهرباء')!.value)); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/أسلاك/, 'table'); await ui.shot('work-items');
  await ui.click('حذف: كهرباء'); await ui.click('حذف', 'dialog'); await ui.closed(); await ui.sees(/فاتنقل للأرشيف/); await ui.click('الأرشيف'); await ui.sees(/كهرباء/, 'table'); await ui.click('استرجاع'); await ui.sees(/الأرشيف فاضي/);
  await ui.click('نشط'); await ui.page.type('[type=search]', 'اسلاك'); await ui.sees(/نتيجة واحدة/); assert.match(ui.page.url(), /q=/);
  await ui.goto('/activity'); await ui.sees(/عدّل العميل/); await ui.click('التفاصيل'); await ui.sees(/من عميل تجريبي إلى اسم جديد/); await ui.shot('activity');
  await ui.goto('/nowhere'); await ui.sees(/مش موجودة/); assert.deepEqual(ui.problems, []);
});
for (const [locale, menu] of [['ar', 'افتح القائمة'], ['en', 'Open menu']] as const) test('phone, ' + locale, async () => {
  const ui = await open(390, locale); await ui.goto('/'); await ui.fits('login'); await ui.signIn('phone@x.test');
  if (locale === 'en') { await ui.click('افتح القائمة'); await ui.click('English'); await ui.sees(/Sign out/); await ui.click('Close'); }
  for (const p of ['/', '/clients', '/parties', '/work-items', '/categories', '/users', '/roles', '/roles/2', '/activity', '/account']) { await ui.goto(p); await ui.page.waitForSelector('main h1'); await ui.fits(p); await ui.shot(`phone-${locale}${p.replaceAll('/', '-')}`); }
  await ui.click(menu); await ui.shot('phone-menu-' + locale); await ui.page.click('nav a[href="/clients"]'); await ui.page.waitForFunction(() => !document.querySelector('.side.open'));
  await ui.page.click('.page-head .primary'); await ui.page.waitForSelector('dialog'); await ui.fits('dialog'); await ui.shot('phone-dialog-' + locale);
  assert.deepEqual(ui.problems, []);
});
