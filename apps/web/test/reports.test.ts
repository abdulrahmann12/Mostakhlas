import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { addUser, pool } from '../../api/test/setup.ts';
import { open } from './browser.ts';
import { add, api, client, custody, project, supplier, transaction } from './seed.ts';

const shop = await add('/projects', { name: 'محل المعادي', clientId: client, contractType: 'PERCENTAGE', supervisionFee: 0, supervisionRate: 10, vatEnabled: false });
await transaction('CLIENT_RECEIPT', 20_000_00, { projectId: shop, date: '2026-11-10' });
for (let i = 1; i <= 60; i++) await transaction('PROJECT_EXPENSE', 100_00 + i, { projectId: i % 3 ? project : shop, workItemId: (i % 5) + 1, costType: i % 2 ? 'MATERIALS' : 'LABOUR', fromId: 1, date: `2026-${i % 2 ? '11' : '12'}-${String((i % 25) + 1).padStart(2, '0')}`, description: `أسمنت دفعة ${i}` });
await transaction('SUPPLIER_INVOICE', 3_000_00, { projectId: project, workItemId: 3, partyId: supplier, description: 'رمل' });
await transaction('ADMIN_EXPENSE', 900_00, { categoryId: 1, fromId: 1, description: 'إيجار المكتب' });
await addUser('acc2@x.test', 'ACCOUNTANT');
const downloads = fs.mkdtempSync(path.join(os.tmpdir(), 'reports-')); after(() => fs.rmSync(downloads, { recursive: true, force: true }));

/** The files inside an .xlsx, which is a zip. */
function unzip(data: Buffer): Record<string, string> {
  const files: Record<string, string> = {};
  let at = data.readUInt32LE(data.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1')) + 16);
  while (data.readUInt32LE(at) === 0x02014b50) {
    const size = data.readUInt32LE(at + 20), name = data.readUInt16LE(at + 28), local = data.readUInt32LE(at + 42), start = local + 30 + data.readUInt16LE(local + 26) + data.readUInt16LE(local + 28), body = data.subarray(start, start + size);
    files[data.toString('utf8', at + 46, at + 46 + name)] = (data.readUInt16LE(at + 10) ? inflateRawSync(body) : body).toString('utf8');
    at += 46 + name + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32);
  }
  return files;
}
type Ui = Awaited<ReturnType<typeof open>>;
const select = async (ui: Ui, label: string, value: string) => { await ui.page.select(`[aria-label="${label}"]`, value); await new Promise((r) => setTimeout(r, 300)); await ui.idle(); };
async function excel(ui: Ui) {
  const before = new Set(fs.readdirSync(downloads)), cdp = await ui.page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads, browserContextId: ui.page.browserContext().id });
  await ui.click('Excel');
  for (let i = 0; i < 100; i++) { const file = fs.readdirSync(downloads).find((f) => !before.has(f) && f.endsWith('.xlsx')); if (file) return { file, files: unzip(fs.readFileSync(path.join(downloads, file))) }; await new Promise((r) => setTimeout(r, 50)); }
  return assert.fail('no Excel file came');
}
const numbers = (sheet: string) => [...sheet.matchAll(/<c [^>]*?(?:t="n")?[^>]*?><v>(-?[\d.]+)<\/v>/g)].map((m) => Number(m[1]));

test('a ready report is customised, saved, shared, found again and deleted', async () => {
  const ui = await open(); await ui.signIn('acc@x.test'); await ui.click('التقارير', 'nav'); await ui.sees(/ربح المشاريع/); await ui.sees(/لسه مفتحتش تقارير/); await ui.shot('reports-home', true);
  await ui.page.click('a[href="/reports/ready/spending"]'); await ui.idle();
  await ui.page.waitForSelector('.report table'); await ui.shot('report-spending', true);
  await ui.click('تخصيص'); await select(ui, 'تجميع حسب', 'project'); await ui.sees(/محل المعادي/, '.report table'); await ui.shot('report-settings', true);
  assert.match(ui.page.url(), /report=/);
  await select(ui, 'ضيف فلتر', 'project'); await ui.choose('filter-project', 'محل'); await ui.sees(/المشروع: محل المعادي/, '.report .toolbar'); await ui.idle(); await ui.page.waitForFunction(() => !/فيلا التجمع/.test((document.querySelector('.report table') as HTMLElement).innerText)); await ui.shot('report-filter', true);
  await ui.page.reload(); await ui.idle(); await ui.sees(/المشروع: محل المعادي/, '.report .toolbar');
  await ui.click('حفظ باسم'); await ui.fill('name', 'مصروف المحل'); await ui.sees(/مالوش صلاحية على البيانات دي/, 'dialog'); await ui.click('المحاسب', 'dialog'); await ui.shot('report-save'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/مصروف المحل/, 'h1'); assert.match(ui.page.url(), /\/reports\/saved\/\d+$/);
  await ui.click('التقارير', 'main'); await ui.sees(/مصروف المحل/, 'aside.side ~ * aside, .reports-home aside'); await ui.sees(/المصروف حسب البند/, '.reports-home aside'); await ui.shot('reports-home-used');

  const other = await open(); await other.signIn('acc2@x.test'); await other.goto('/reports'); await other.sees(/من محاسب تجريبي/); await other.click('مصروف المحل'); await other.sees(/محل المعادي/, '.report'); assert.equal(await other.page.$('[aria-label^="حذف"]'), null, 'only the owner deletes'); await other.sees(/حفظ باسم/, 'main');

  await ui.click('مصروف المحل', '.reports-home aside'); await ui.page.click('.page-head .icon'); await ui.click('حذف', 'dialog'); await ui.sees(/تقارير جاهزة/); await ui.sees(/عدّل أي تقرير واحفظه/);
  await other.page.reload(); await other.sees(/مش موجود/); assert.deepEqual([...ui.problems, ...other.problems.filter((p) => !/404/.test(p))], []);
});
test('a new report: columns, order, months across, amounts, and wrong settings', async () => {
  const ui = await open(1440); await ui.signIn('owner@x.test'); await ui.goto('/reports'); await ui.click('تقرير جديد'); await ui.sees(/التقرير عن إيه/); await ui.shot('report-new'); await ui.page.click('a[href="/reports/new/movements"]'); await ui.idle(); await ui.sees(/أسمنت دفعة/, 'table');
  await ui.click('شيل: نوع الحركة'); await ui.click('لفوق: البيان'); await select(ui, 'ضيف عمود', 'party'); await ui.sees(/مورد الأسمنت/, 'table'); await ui.shot('report-columns');
  assert.deepEqual(await ui.page.$$eval('.report thead th', (h) => h.map((x) => x.textContent)), ['التاريخ', 'البيان', 'المشروع', 'المقبوض من العملاء', 'المدفوع', 'الطرف']);
  await ui.click('رمل', 'table'); await ui.sees(/3,000/, 'dialog'); await ui.page.keyboard.press('Escape'); await ui.closed();
  await select(ui, 'تجميع حسب', 'workItem'); await ui.page.select('.settings label select', 'month'); await ui.sees(/نوفمبر 2026/, '.report thead'); await ui.idle(); assert.doesNotMatch(await ui.text('.report table'), /محارة/, 'a work item received nothing'); await select(ui, 'الرقم', 'spent'); await ui.sees(/محارة/, '.report table'); await ui.shot('report-months', true);
  await select(ui, 'الفترة', 'custom'); await ui.page.waitForSelector('.report input[type=date]');
  for (const [i, v] of [[0, '2026-12-20'], [1, '2026-11-01']] as const) await ui.page.$$eval('.report input[type=date]', (e, n, value) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(e[n], value); e[n]!.dispatchEvent(new Event('input', { bubbles: true })); }, i, v);
  await ui.sees(/تاريخ البداية بعد تاريخ النهاية/); assert.ok(await ui.page.$eval('.page-head .primary', (b) => (b as HTMLButtonElement).disabled)); await ui.shot('report-wrong');
  await ui.click('ارجع للأصل'); await ui.sees(/أسمنت دفعة/, 'table'); await ui.goto('/reports/new/nothing'); await ui.sees(/مش موجود/); await ui.goto('/reports/ready/profit?report={bad'); await ui.sees(/فيلا التجمع/, 'table'); await ui.shot('report-profit', true);
  const link = (def: object) => '/reports/ready/profit?report=' + encodeURIComponent(JSON.stringify({ dataset: 'projects', columns: ['project', 'cost'], group: [], across: null, filters: [], sort: null, period: { preset: 'all', from: null, to: null }, chart: false, ...def }));
  for (const old of [{ filters: [{ field: 'nope', values: [1] }] }, { columns: ['project', 'gone'] }, { period: { preset: 'never' } }, { sort: { field: 'constructor' } }]) { await ui.goto(link(old)); await ui.sees(/دفع العميل/, '.report thead'); } assert.deepEqual(ui.problems, []);
});
test('my saved report is changed, copied, and changed again', async () => {
  const ui = await open(); await ui.signIn('acc@x.test'); await ui.goto('/reports/ready/profit'); await ui.click('حفظ باسم'); await ui.fill('name', 'تقريري'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/تقريري/, 'h1'); const own = ui.page.url();
  const heads = () => ui.page.$$eval('.report thead th', (h) => h.map((x) => x.textContent)), save = async () => { await ui.click('حفظ', '.page-head'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.idle(); };
  await ui.click('تخصيص'); await ui.click('شيل: العميل'); await save(); await ui.goto(new URL(own).pathname); await ui.sees(/المشروع/, '.report thead'); assert.ok(!(await heads()).includes('العميل'), 'the change stayed');
  await ui.click('تخصيص'); await ui.click('شيل: الإنجاز'); await save(); await ui.sees(/تخصيص/, '.report'); await ui.page.waitForFunction(() => !(document.querySelector('.report thead') as HTMLElement).innerText.includes('الإنجاز'));
  await ui.click('تخصيص').catch(() => {}); await ui.click('شيل: التكلفة'); await ui.click('حفظ نسخة'); await ui.fill('name', 'نسخة'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/نسخة/, 'h1'); assert.notEqual(ui.page.url(), own);
  await ui.goto(new URL(own).pathname); await ui.sees(/التكلفة/, '.report thead'); assert.ok(!(await heads()).includes('الإنجاز')); assert.deepEqual(ui.problems, []);
});
test('Excel holds real numbers and dates, and the same total as the screen', async () => {
  const ui = await open(); await ui.signIn('acc@x.test');
  const def = { dataset: 'movements', columns: ['date', 'description', 'cost'], group: [], across: null, filters: [{ field: 'project', values: [shop] }], sort: { field: 'date', desc: false }, period: { preset: 'all', from: null, to: null }, chart: false };
  await ui.goto('/reports/new/movements?report=' + encodeURIComponent(JSON.stringify(def))); await ui.sees(/أسمنت دفعة/, 'table');
  const { file, files } = await excel(ui), sheet = files['xl/worksheets/sheet1.xml']!, shown = Number((await ui.text('.report tfoot')).replace(/[^\d.]/g, '')), sum = Number((await pool.query("SELECT sum(amount) s FROM transactions WHERE project_id = $1 AND type = 'PROJECT_EXPENSE'", [shop])).rows[0].s);
  assert.match(file, /^تقرير جديد/); assert.match(sheet, /rightToLeft="(1|true)"/); assert.equal(shown, sum); assert.equal(numbers(sheet).at(-1), sum, 'the total');
  const serial = (iso: string) => Date.parse(iso) / 86_400_000 + 25_569, first = (await pool.query("SELECT to_char(min(date), 'YYYY-MM-DD') d FROM transactions WHERE project_id = $1", [shop])).rows[0].d;
  assert.ok(numbers(sheet).includes(serial(first)), 'the first date is that day, not the day before');
  await pool.query('INSERT INTO progress_entries (project_id, date, percent, created_by) SELECT $1, \'2026-12-02\', 12.5, id FROM users LIMIT 1', [shop]).catch((e) => assert.fail(String(e))); await ui.goto('/reports/ready/profit'); await ui.sees(/12\.5%/, 'table'); const percent = (await excel(ui)).files; assert.ok(numbers(percent['xl/worksheets/sheet1.xml']!).includes(0.125)); assert.match(percent['xl/styles.xml']!, /numFmtId="10"/, '0.00%, a format built into Excel');
  if (process.env.SHOTS) fs.copyFileSync(path.join(downloads, file), process.env.SHOTS + '/report.xlsx'); assert.deepEqual(ui.problems, []);
});
test('print shows every row, the period and the filters, without the controls', async () => {
  const ui = await open(); await ui.signIn('acc@x.test'); await ui.goto(`/cash?account=${custody}`); await ui.goto('/reports/ready/statement'); await ui.page.waitForSelector('.report table'); await ui.fits('statement'); await ui.shot('report-statement');
  assert.ok(await ui.page.$eval('.table-scroll', (e) => e.scrollWidth <= e.clientWidth), 'the balance is in view without scrolling'); await ui.page.evaluate(() => { window.print = () => { document.title = 'printed'; }; }); await ui.click('طباعة أو PDF'); assert.equal(await ui.page.title(), 'printed');
  for (let i = 0; i < 18; i++) await Promise.all(Array.from({ length: 10 }, (_, k) => transaction('ADMIN_EXPENSE', 1_00, { categoryId: 1, fromId: 1, date: '2026-10-05', description: `ورق ${i * 10 + k}` })));
  const lines = () => ui.page.$$eval('.report tbody tr', (r) => r.length); await ui.goto('/reports/new/movements'); await ui.sees(/اعرض كل/, '.report'); assert.equal(await lines(), 200);
  await ui.page.evaluate(() => { dispatchEvent(new Event('beforeprint')); }); const every = Number((await pool.query("SELECT count(*) n FROM transactions WHERE status = 'POSTED'")).rows[0].n); assert.ok(every > 200); assert.equal(await lines(), every, 'the browser menu prints every row too');
  await ui.goto('/reports/ready/statement'); await ui.page.waitForSelector('.report table'); await ui.page.emulateMediaType('print'); await ui.sees(/اتعمل/, '.report'); assert.equal(await ui.page.$eval('.report .toolbar', (e) => e.checkVisibility()), false);
  if (process.env.SHOTS) await ui.page.pdf({ path: process.env.SHOTS + '/report.pdf', format: 'A4' }); assert.deepEqual(ui.problems, []);
});
test('on a phone, in English, and from a project', async () => {
  await pool.query("UPDATE users SET locale = 'en' WHERE email = 'acc2@x.test'"); const ui = await open(390); await ui.signIn('acc2@x.test');
  for (const [at, name] of [['/reports', 'home'], ['/reports/ready/profit', 'profit'], ['/reports/ready/admin', 'admin'], ['/reports/ready/statement', 'statement'], ['/reports/new/movements', 'new']] as const) { await ui.goto(at); if (name !== 'home') await ui.page.waitForSelector('.report table'); await ui.fits(name); await ui.shot('phone-report-' + name, true); assert.doesNotMatch(await ui.text('.report-page .page-head'), /[؀-ۿ]/); }
  const wide = await open(); await wide.signIn('acc2@x.test');
  for (const key of ['profit', 'budget', 'clients', 'contractors', 'suppliers', 'spending', 'admin', 'monthly', 'custody', 'statement', 'vat']) { await wide.goto('/reports/ready/' + key); await wide.page.waitForSelector('.report table, .report .empty'); await wide.fits(key); await wide.shot('en-report-' + key); assert.doesNotMatch(await wide.text('main'), /undefined|NaN|\[object/); }
  await wide.goto(`/projects/${project}`); await wide.click('Cost', '.tabs'); await wide.click('Report', 'main'); await wide.sees(/Project: فيلا التجمع/, '.report .toolbar'); await wide.page.goBack(); await wide.sees(/فيلا التجمع/, 'h1'); assert.deepEqual([...ui.problems, ...wide.problems], []);
});
test('the statement of one account opens as a report, with its dates', async () => {
  const ui = await open(); await ui.signIn('acc@x.test'); await ui.goto(`/transactions?account=${custody}&from=2026-12-01&to=2026-12-31`); await ui.click('تقرير', 'main'); await ui.sees(/الحساب: عهدة الموقع/, '.report .toolbar'); await ui.sees(/5,000/, '.report table'); assert.doesNotMatch(await ui.text('.report table'), /البنك\n/);
  assert.deepEqual(await ui.page.$$eval('.report input[type=date]', (e) => e.map((x) => (x as HTMLInputElement).value)), ['2026-12-01', '2026-12-31']); assert.deepEqual(ui.problems, []);
});
test('people without the permission do not find reports', async () => {
  const ui = await open(); await ui.signIn('eng@x.test'); assert.doesNotMatch(await ui.text(), /التقارير/); await ui.goto('/reports/ready/profit'); await ui.sees(/مالكش صلاحية/); assert.equal((await api.get('/reports')).status, 200);
});
