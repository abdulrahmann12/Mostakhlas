import assert from 'node:assert/strict';
import test from 'node:test';
import { setToday } from '../../api/test/setup.ts';
import { open } from './browser.ts';
import { excel, numbers } from './excel.ts';
import { add, api, client, project, supplier, transaction } from './seed.ts';

await setToday('2027-01-05');
const send = async (path: string, body: object) => { const r = await api.post(path, body); assert.ok(r.status < 300, path + JSON.stringify(r.body)); };
const old = await add('/projects', { name: 'عمارة قديمة', clientId: client, contractType: 'FIXED', supervisionFee: 0, supervisionRate: 0, vatEnabled: false });
const bare = await add('/projects', { name: 'شقة من غير مقايسة', clientId: client, contractType: 'FIXED', supervisionFee: 0, supervisionRate: 0, vatEnabled: false });
await send(`/projects/${project}/boq`, { kind: 'ORIGINAL', date: '2026-10-05', amount: 200_000_00 }); await send(`/projects/${project}/progress`, { date: '2026-12-10', percent: 40 });
await send(`/projects/${old}/boq`, { kind: 'ORIGINAL', date: '2025-06-01', amount: 100_000_00 }); await send(`/projects/${old}/progress`, { date: '2026-12-10', percent: 60 });
await transaction('PROJECT_EXPENSE', 20_000_00, { projectId: project, workItemId: 3, costType: 'MATERIALS', fromId: 1, description: 'أسمنت' }); await transaction('SUPPLIER_INVOICE', 8_000_00, { projectId: project, workItemId: 3, partyId: supplier }); await transaction('ADMIN_EXPENSE', 1_500_00, { categoryId: 1, fromId: 1, description: 'إيجار المكتب' });
await transaction('PROJECT_EXPENSE', 500_00, { projectId: bare, workItemId: 3, costType: 'LABOUR', fromId: 1, description: 'نجار' });
const next = async () => (await api.get('/accounting/periods')).body.next;

test('a manual entry is written, checked, found and cancelled', async () => {
  const ui = await open(); await ui.signIn('acc@x.test'); await ui.click('دفتر القيود', 'nav'); await ui.sees(/أسمنت/); await ui.shot('journal', true);
  await ui.click('قيد يدوي'); await ui.fill('description', 'شراء عدة'); await ui.date('date', '2026-12-15'); await ui.choose('lines.0.accountId', 'الثابتة'); await ui.fill('lines.0.debit', '12000'); await ui.choose('lines.1.accountId', 'البنك'); await ui.fill('lines.1.credit', '11000'); await ui.sees(/الفرق/, 'dialog'); await ui.click('حفظ', 'dialog'); await ui.sees(/المدين لازم يساوي الدائن/, 'dialog'); await ui.shot('entry-form');
  await ui.fill('lines.1.credit', '12000'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/شراء عدة/, '.entries');
  await ui.click('إلغاء القيد: شراء عدة'); await ui.click('إلغاء القيد', 'dialog'); await ui.closed(); await ui.sees(/عكس قيد/, '.entries'); await ui.sees(/ملغي/, '.entries'); await ui.shot('journal-cancelled');
  await ui.page.select('[aria-label="نوع القيد"], [aria-label="النوع"]', 'MANUAL'); await ui.page.waitForFunction(() => document.querySelectorAll('.entries > li').length === 2);
  await ui.goto('/journal'); await ui.click('أسمنت', '.entries'); await ui.sees(/20,000/, 'dialog'); assert.deepEqual(ui.problems, []);
});
test('own accounts: add, rename, use, and no delete after use', async () => {
  const ui = await open(); await ui.signIn('acc@x.test'); await ui.goto('/journal/accounts'); await ui.sees(/حقوق ملكية/); await ui.click('حساب جديد'); await ui.click('حفظ', 'dialog'); await ui.page.waitForSelector('dialog [aria-invalid=true]');
  await ui.fill('name', 'قرض البنك'); await ui.page.select('[name=type]', 'LIABILITY'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/قرض البنك/, 'main'); await ui.shot('accounts', true);
  await ui.click('تعديل: قرض البنك'); await ui.fill('name', 'قرض العربية'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/قرض العربية/, 'main');
  const accounts = (await api.get('/accounting/accounts')).body, id = (code: string) => accounts.find((a: any) => a.code === code || a.name === code).id;
  await send('/accounting/journal', { date: '2026-12-20', description: 'استلام القرض', requestKey: crypto.randomUUID(), lines: [{ accountId: id('1100'), debit: 30_000_00 }, { accountId: id('قرض العربية'), credit: 30_000_00 }] });
  await ui.click('حذف: قرض العربية'); await ui.click('حذف', 'dialog'); await ui.sees(/عليه قيود/, 'dialog'); await ui.page.keyboard.press('Escape'); await ui.closed(); await ui.click('قرض العربية', 'main'); await ui.sees(/استلام القرض/, '.entries');
  await ui.goto('/transactions?account=1'); await ui.sees(/استلام القرض\s+قيد يدوي/, 'main table'); await ui.sees(/إيجار المكتب/, 'main table'); await ui.shot('bank-manual'); assert.deepEqual(ui.problems, []);
});
test('the four statements: numbers, notes, links, Excel and print', async () => {
  const ui = await open(); await ui.signIn('acc@x.test'); await ui.goto('/reports'); await ui.sees(/القوائم المالية/); await ui.shot('reports-statements', true); await ui.click('قائمة الدخل\n\nالشركة كسبت كام', 'main').catch(() => ui.page.click('a[href^="/reports/statements/income"]')); await ui.idle();
  await ui.page.select('[aria-label="الفترة"]', 'lastYear'); await ui.sees(/110,000/, '.financial'); await ui.sees(/لسه متسجلش/); await ui.sees(/شقة من غير مقايسة/, '.financial'); await ui.shot('statement-income', true);
  const { files } = await excel(ui), sheet = numbers(files['xl/worksheets/sheet1.xml']!); assert.ok(sheet.includes(110000) && sheet.includes(140000), String(sheet));
  await ui.page.emulateMediaType('print'); await ui.shot('statement-print', true); assert.equal(await ui.page.$eval('.financial .toolbar', (e) => (e as HTMLElement).checkVisibility()), false); await ui.page.emulateMediaType('screen');
  await ui.page.click('.financial a[href^="/journal?account="]'); await ui.idle(); await ui.sees(/إيجار المكتب/, '.entries'); assert.match(ui.page.url(), /from=2026-01-01&to=2026-12-31/);
  for (const [key, words] of [['balance', /الالتزامات وحقوق الملكية/], ['cashFlow', /الفلوس آخر المدة/], ['trial', /رصيد مدين/]] as const) { await ui.goto('/reports/statements/' + key); await ui.page.select('[aria-label="الفترة"]', 'lastYear'); await ui.sees(words, '.financial'); await ui.idle(); await ui.shot('statement-' + key, true); assert.ok(numbers((await excel(ui)).files['xl/worksheets/sheet1.xml']!).length > 5); }
  await ui.goto('/reports/statements/nothing'); await ui.sees(/مش موجود/); assert.deepEqual(ui.problems, []);
});
test('closing the year: checks, warning, one confirmation, then locked', async () => {
  const ui = await open(); await ui.signIn('acc@x.test'); await ui.click('قفل الفترات', 'nav'); await ui.sees(/الربع الأول 2026/); await ui.sees(/مفيش نسبة إنجاز/); await ui.shot('period-empty', true);
  for (const name of ['الأول', 'التاني', 'التالت']) { await ui.sees(new RegExp(`الربع ${name} 2026`), 'main .card'); await ui.click('قفل الفترة', 'main'); await ui.click('قفل الفترة', 'dialog'); await ui.closed(); }
  await ui.sees(/الربع الرابع 2026/, 'main .card'); await ui.sees(/بدأ قبل 2026/); await ui.sees(/140,000/); assert.ok(await ui.page.$eval('main .primary', (b) => (b as HTMLButtonElement).disabled), 'the old project is not checked yet'); await ui.shot('period-year', true);
  await ui.click('راجعت أرقام المشاريع دي'); await ui.click('قفل الفترة', 'main'); await ui.sees(/للأرباح المرحلة/, 'dialog'); await ui.shot('period-confirm'); await ui.click('قفل الفترة', 'dialog'); await ui.closed(); await ui.sees(/الربع الأول 2027/); await ui.sees(/لسه مخلصتش/); await ui.shot('period-closed', true);
  assert.equal(await ui.page.evaluate(() => [...document.querySelectorAll('button')].some((b) => b.innerText.includes('إعادة فتح'))), false, 'the accountant does not reopen');
  await ui.goto('/journal'); await ui.click('قيد يدوي'); await ui.fill('description', 'متأخر'); await ui.date('date', '2026-12-31'); await ui.choose('lines.0.accountId', 'أصول'); await ui.fill('lines.0.debit', '10'); await ui.choose('lines.1.accountId', 'البنك'); await ui.fill('lines.1.credit', '10'); await ui.click('حفظ', 'dialog'); await ui.sees(/التاريخ ده في فترة مقفولة/, 'dialog'); await ui.shot('closed-date');
  await ui.goto('/transactions'); await ui.click('حركة جديدة'); await ui.click('مصروف إداري', 'dialog'); await ui.page.waitForSelector('[name=amount]'); await ui.fill('amount', '50'); await ui.choose('categoryId', 'إيجار'); await ui.date('date', '2026-12-31'); await ui.click('تسجيل الحركة', 'dialog'); await ui.sees(/التاريخ ده في فترة مقفولة/, 'dialog'); await ui.shot('closed-transaction');
  await ui.goto('/reports/statements/income?from=2026-01-01&to=2026-12-31'); await ui.sees(/110,000/, '.financial'); assert.doesNotMatch(await ui.text(), /لسه متسجلش/); assert.deepEqual(ui.problems, []);
});
test('only the owner reopens, with a reason that is kept', async () => {
  const ui = await open(); await ui.signIn('owner@x.test'); await ui.goto('/periods'); await ui.click('إعادة فتح'); await ui.click('حفظ', 'dialog'); await ui.page.waitForSelector('dialog [aria-invalid=true]'); await ui.fill('reason', 'فاتورة ناقصة'); await ui.shot('period-reopen'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/الربع الرابع 2026/, 'main .card'); assert.equal((await next()).total, 0, 'nothing is posted twice');
  await ui.goto('/activity'); await ui.sees(/فتح تاني/); await ui.shot('activity-periods'); assert.deepEqual(ui.problems, []);
});
test('on a phone and in English', async () => {
  const ui = await open(390); await ui.signIn('acc@x.test');
  for (const [name, path] of [['journal', '/journal'], ['accounts', '/journal/accounts'], ['periods', '/periods'], ['income', '/reports/statements/income?from=2026-01-01&to=2026-12-31'], ['trial', '/reports/statements/trial'], ['reports', '/reports']] as const) { await ui.goto(path); await ui.fits(name); assert.deepEqual(await ui.page.$$eval('.note', (n) => n.filter((x) => !x.textContent).length), 0, 'an empty note on ' + name); await ui.shot('phone-' + name, true); }
  await ui.goto('/journal'); await ui.click('قيد يدوي'); await ui.fits('entry'); await ui.shot('phone-entry');
  const en = await open(); await en.signIn('owner@x.test'); await en.click('English');
  for (const [name, path, words] of [['journal', '/journal', /Debit/i], ['periods', '/periods', /Before closing|Close period/], ['balance', '/reports/statements/balance', /Bank[\s\S]*Cash box[\s\S]*Liabilities and equity/], ['role', '/roles/new', /reopen/]] as const) { await en.goto(path); await en.sees(words); assert.doesNotMatch((await en.text('.page-head')), /[\u0600-\u06ff]/); await en.shot('en-' + name, true); }
  assert.deepEqual([...ui.problems, ...en.problems], []);
});
test('people without the permission do not find accounting', async () => {
  const ui = await open(); await ui.signIn('eng@x.test'); assert.doesNotMatch(await ui.text('nav'), /دفتر القيود|قفل الفترات/);
  for (const path of ['/journal', '/periods', '/reports/statements/income']) { await ui.goto(path); assert.doesNotMatch(await ui.text('main'), /مدين|الإيراد|صافي الربح/); } assert.deepEqual(ui.problems, []);
});
