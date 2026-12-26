import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { open } from './browser.ts';
import { transaction, supplier, project } from './seed.ts';

test('record, copy the next one, see the effect, edit, and cancel', async () => {
  const ui = await open(); await ui.signIn('acc@x.test'); await ui.sees(/45,000/); await ui.shot('money-home');
  await ui.goto('/transactions'); await ui.sees(/114,000/, 'table');
  await ui.click('حركة جديدة'); await ui.page.waitForSelector('[name=amount]'); await ui.click('تسجيل الحركة', 'dialog'); await ui.sees(/الخانة دي مطلوبة/, 'dialog');
  assert.equal(await ui.page.evaluate(() => document.activeElement?.getAttribute('name')), 'amount', 'the first wrong field has the focus');
  await ui.page.type('[name=amount]', '١٥٠٠٫٥ab'); assert.equal(await ui.page.$eval('[name=amount]', (e) => (e as HTMLInputElement).value), '1500.5', 'Arabic digits work, letters are ignored');
  await ui.choose('projectId', 'النور'); await ui.choose('workItemId', 'محاره'); await ui.fill('description', 'شكاير أسمنت');
  await ui.sees(/رصيد الخزنة بعد الحركة\s*43,499.5/, 'dialog .effect'); await ui.shot('money-form');
  await ui.click('تسجيل وإضافة تاني', 'dialog'); await ui.sees(/اتسجل 1/, 'dialog');
  await ui.page.type('[name=amount]', '1500.5'); await ui.sees(/اتأكد إنها مش متكررة/, 'dialog .effect'); await ui.fill('amount', '200'); await ui.click('مصنعيات', 'dialog'); await ui.fill('description', 'يوميات');
  await ui.click('تسجيل الحركة', 'dialog'); await ui.closed(); await ui.sees(/شكاير أسمنت[\s\S]*/, 'table'); await ui.sees(/يوميات/, 'table'); await ui.shot('money-list');
  await ui.page.type('[type=search]', 'شكاير'); await ui.sees(/نتيجة واحدة/); await ui.page.click('table .name-button'); await ui.click('تعديل', 'dialog'); await ui.page.waitForSelector('[name=amount]'); await ui.fill('amount', '1600'); await ui.sees(/43,200/, 'dialog .effect'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/1,600/, 'table');
  await ui.page.click('table .name-button'); await ui.sees(/فيلا التجمع/, 'dialog'); await ui.click('سجل الحركة', 'dialog'); await ui.page.click('dialog .activity details summary'); await ui.sees(/من 1,500.5 إلى 1,600/, 'dialog'); await ui.shot('money-detail');
  await ui.click('إلغاء الحركة', 'dialog'); await ui.click('إلغاء الحركة', 'dialog footer'); await ui.closed(); await ui.sees(/ملغية/, 'table');
  assert.deepEqual(ui.problems, []);
});
test('supplier on credit, then paid from what is owed', async () => {
  await transaction('SUPPLIER_INVOICE', 9_000_00, { projectId: project, workItemId: 1, partyId: supplier });
  const ui = await open(); await ui.signIn('acc@x.test'); await ui.goto('/transactions'); await ui.click('حركة جديدة'); await ui.click('سداد مورد', 'dialog'); await ui.page.type('[name=amount]', '4000'); await ui.choose('debt', 'الاسمنت'); await ui.click('تسجيل الحركة', 'dialog'); await ui.closed();
  await ui.click('حركة جديدة'); await ui.click('سداد مورد', 'dialog'); await ui.page.click('[name=debt]'); await ui.sees(/المستحق له 5,000/, 'dialog'); await ui.page.keyboard.press('Escape'); await ui.page.waitForFunction(() => !document.querySelector('[role=listbox]')); assert.ok(await ui.page.$('dialog'), 'Escape closes only the list');
  assert.deepEqual(ui.problems, []);
});
test('statement of one account by period; English', async () => {
  const ui = await open(); await ui.signIn('owner@x.test'); await ui.goto('/transactions'); const id = await ui.page.$$eval('[aria-label="الحساب"] option', (o) => (o as HTMLOptionElement[]).find((x) => x.text === 'البنك')!.value);
  await ui.page.select('[aria-label="الحساب"]', id); await ui.sees(/رصيد آخر المدة\s*64,000/); await ui.shot('money-statement');
  await ui.page.select('[aria-label="الفترة"]', 'custom'); await ui.page.$eval('[aria-label="من تاريخ"]', (e) => { const i = e as HTMLInputElement; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, '2026-12-02'); i.dispatchEvent(new Event('input', { bubbles: true })); });
  await ui.sees(/رصيد أول المدة\s*64,000/); assert.match(ui.page.url(), /from=2026-12-02/);
  await ui.click('English'); for (const [p, text] of [['/transactions', /Client payment/], ['/custody', /Cash and custody/], ['/projects', /Fixed value/], ['/openings', /Opening balances/]] as const) { await ui.goto(p); await ui.sees(text); await ui.shot('money-en' + p.replace('/', '-')); }
  assert.deepEqual(ui.problems, []);
});
test('owner adds a project and an opening balance', async () => {
  const ui = await open(); await ui.signIn('owner@x.test'); await ui.goto('/projects'); await ui.click('New project').catch(() => ui.click('مشروع جديد')); if (await ui.page.$eval('html', (e) => e.lang) === 'en') { await ui.page.keyboard.press('Escape'); await ui.closed(); await ui.click('العربية'); await ui.click('مشروع جديد'); }
  await ui.click('حفظ', 'dialog'); await ui.sees(/الخانة دي مطلوبة/, 'dialog'); await ui.fill('name', 'مكتب المعادي'); await ui.choose('clientId', 'النور'); await ui.click('نسبة من التكلفة', 'dialog'); await ui.fill('supervisionRate', '150'); await ui.click('حفظ', 'dialog'); await ui.sees(/مش صحيحة/, 'dialog');
  await ui.fill('supervisionRate', '12.5'); await ui.shot('project-form'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/مكتب المعادي/, 'table');
  await ui.goto('/openings'); await ui.click('تعديل: مكتب المعادي'); await ui.fill('amount', '-2500'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/-2,500/); await ui.shot('openings-ar'); assert.deepEqual(ui.problems, []);
});
test('phone: a custody holder records with a photo, the accountant approves', async () => {
  const phone = await open(390); await phone.signIn('holder@x.test'); await phone.sees(/معاك من العهدة\s*5,000/); await phone.shot('phone-custody'); await phone.click('تسجيل مصروف'); await phone.page.waitForSelector('[name=amount]');
  assert.doesNotMatch(await phone.text('dialog'), /الصرف من|قبض/); await phone.page.type('[name=amount]', '350'); await phone.choose('projectId', 'فيلا'); await phone.choose('workItemId', 'كهرباء'); await phone.fill('description', 'مفاتيح');
  const file = `${process.env.TEMP}/mostakhlas-test-${process.pid}.png`; fs.writeFileSync(file, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  await (await phone.page.$('dialog input[type=file]'))!.uploadFile(file); await phone.page.waitForSelector('dialog .photos img'); fs.rmSync(file); await phone.fits('form'); await phone.shot('phone-form');
  await phone.sees(/بعد الحركة/, 'dialog .effect'); const footer = await phone.page.$eval('dialog footer', (e) => e.getBoundingClientRect().height / innerHeight); assert.ok(footer < 0.3, `the buttons cover ${Math.round(footer * 100)}% of the phone`);
  await phone.click('إرسال للاعتماد', 'dialog'); await phone.closed(); await phone.sees(/4,650[\s\S]*مستنية اعتماد/); await phone.fits('custody');
  const office = await open(); await office.signIn('acc@x.test'); await office.goto('/custody'); await office.sees(/مفاتيح/, 'table'); await office.shot('custody-waiting');
  await office.page.click('table .name-button'); await office.page.waitForFunction(() => { const i = document.querySelector<HTMLImageElement>('dialog .photos img'); return i?.complete && i.naturalWidth > 0; }); await office.click('إغلاق', 'dialog'); await office.closed();
  await office.click('اعتماد المحدد (1)'); await office.sees(/مفيش مصروفات مستنية/); await phone.goto('/'); await phone.sees(/4,650[\s\S]*معتمدة/); await phone.goto('/transactions'); await phone.sees(/مالكش صلاحية/);
  assert.deepEqual([...phone.problems, ...office.problems], []);
});
test('phone: every money page fits', async () => {
  const ui = await open(390); await ui.signIn('acc@x.test');
  for (const p of ['/', '/transactions', '/custody', '/projects', '/openings']) { await ui.goto(p); await ui.page.waitForSelector('main h1'); await ui.fits(p); await ui.shot('phone-money' + p.replace('/', '-')); }
  for (const [lang, add, after] of [['ar', 'حركة جديدة', /بعد الحركة/], ['en', 'New transaction', /after/i]] as const) {
    if (lang === 'en') { await ui.goto('/'); await ui.click('افتح القائمة'); await ui.click('English'); await ui.sees(/Sign out/); await ui.click('Close'); }
    await ui.goto('/transactions'); await ui.click(add); await ui.page.waitForSelector('[name=amount]'); await ui.page.type('[name=amount]', '99999'); await ui.choose('projectId', 'فيلا'); await ui.choose('workItemId', lang === 'ar' ? 'محاره' : 'Plaster'); await ui.sees(after, 'dialog .effect'); await ui.fits('form ' + lang); assert.ok(await ui.page.$eval('dialog .effect', (e) => e.getBoundingClientRect().width > 300), 'the summary has its own line'); await ui.shot('phone-office-form-' + lang);
  }
  assert.deepEqual(ui.problems, []);
});
