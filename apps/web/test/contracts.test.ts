import assert from 'node:assert/strict';
import test from 'node:test';
import { open } from './browser.ts';
import { add, client, contractor, project, supplier, transaction } from './seed.ts';

const at = `/projects/${project}`;

test('contract, statements, payment, print', async () => {
  const site = await add('/projects', { name: 'عمارة الشروق', clientId: client, contractType: 'FIXED', supervisionFee: 0, supervisionRate: 0, vatEnabled: false });
  const ui = await open(); await ui.signIn('acc@x.test'); await ui.goto('/contracts'); await ui.sees(/لسه مفيش عقود/); await ui.click('عقد جديد', '.page-head');
  await ui.click('حفظ', 'dialog'); await ui.sees(/الخانة دي مطلوبة/, 'dialog'); await ui.choose('partyId', 'المحار'); await ui.choose('projectId', 'الشروق'); await ui.choose('workItemId', 'محار');
  await ui.fill('lines.0.description', 'محارة داخلية'); await ui.fill('lines.0.unit', 'م٢'); await ui.fill('lines.0.qty', '1000'); await ui.fill('lines.0.rate', '80');
  await ui.click('سطر جديد', 'dialog'); await ui.fill('lines.1.description', 'محارة واجهات'); await ui.fill('lines.1.qty', '200.5'); await ui.fill('lines.1.rate', '100'); await ui.sees(/100,050/, 'dialog footer'); await ui.shot('contract-form'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/سجل الكميات المنفذة/);
  await ui.click('مستخلص جديد'); await ui.click('حفظ', 'dialog'); await ui.sees(/اكتب كمية جديدة/, 'dialog'); await ui.date('date', '2026-12-10'); await ui.fill('lines.0.qty', '100'); await ui.fill('lines.0.payout', '90'); await ui.sees(/7,200/, 'dialog footer'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/مستخلص 1/, 'table');
  await ui.click('دفعة'); await ui.page.waitForSelector('[name=amount]'); assert.equal(await ui.page.$eval('[name=amount]', (e) => (e as HTMLInputElement).value), '7200'); await ui.fill('amount', '5000'); await ui.click('تسجيل الحركة', 'dialog'); await ui.closed(); await ui.sees(/2,200/, '.figures');
  await ui.click('مستخلص جديد'); await ui.fill('lines.0.qty', '50'); await ui.sees(/10,800[\s\S]*5,000[\s\S]*5,800/, 'dialog footer'); await ui.shot('statement-form'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/5,800/, '.figures'); await ui.shot('contract-page');
  await ui.click('مستخلص 2', 'table'); await ui.sees(/100\s+50\s+150/, 'table'); await ui.shot('statement-page'); await ui.page.emulateMediaType('print'); await ui.sees(/الحسابات/, '.signatures'); assert.equal(await ui.page.$eval('nav', (e) => e.checkVisibility()), false); assert.ok(await ui.page.$eval('main', (e) => e.getBoundingClientRect().width > 1000), 'the paper is used in full'); await ui.shot('statement-print'); await ui.page.emulateMediaType();
  await ui.goto(`/parties/${contractor}`); await ui.sees(/عمارة الشروق[\s\S]*5,800/, 'table'); await ui.shot('contractor-card'); await ui.goto(`/projects/${site}?tab=contracts`); await ui.sees(/مقاول المحارة[\s\S]*5,800/, 'table'); await ui.shot('project-contracts');
  assert.deepEqual(ui.problems, []);
});
test('every new page fits a phone, in both languages, and reads well in English', async () => {
  await transaction('SUPPLIER_INVOICE', 9_000_00, { projectId: project, workItemId: 1, partyId: supplier });
  const contract = await add('/contracts', { projectId: project, partyId: contractor, workItemId: 3, lines: [{ description: 'Plaster', unit: 'm2', qty: 100, rate: 50_00 }] });
  const pages = [at, at + '?tab=value', at + '?tab=progress', at + '?tab=contracts', '/contracts', `/contracts/${contract}`, `/parties/${contractor}`, `/parties/${supplier}`, `/clients/${client}`, '/alerts'], name = (p: string) => p.replace(/[/?=]/g, '-');
  const ar = await open(390); await ar.signIn('owner@x.test');
  for (const p of pages) { await ar.goto(p); await ar.page.waitForSelector('main h1'); await ar.fits(p); await ar.shot('phone-ar' + name(p)); }
  await ar.goto(`/contracts/${contract}`); await ar.click('مستخلص جديد'); await ar.fits('statement'); await ar.shot('phone-statement-form'); await ar.goto(`/contracts/${contract}`); await ar.click('تعديل', '.page-head'); await ar.fits('contract'); await ar.shot('phone-contract-form');
  const en = await open(); await en.signIn('owner@x.test'); await en.click('English'); await en.sees(/Sign out/);
  for (const p of pages) { await en.goto(p); await en.page.waitForSelector('main h1'); await en.shot('en' + name(p)); await en.page.setViewport({ width: 390, height: 844 }); await en.fits('en ' + p); await en.page.setViewport({ width: 1280, height: 900 }); }
  assert.deepEqual([...ar.problems, ...en.problems], []);
});
