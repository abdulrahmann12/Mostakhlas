import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { open } from './browser.ts';
import { add, api, client, contractor, project, supplier, transaction } from './seed.ts';

const remove = async (ui: Awaited<ReturnType<typeof open>>, label: string) => { await ui.click(label); await ui.click('حذف', 'dialog'); await ui.closed(); };

test('everything on a project can be corrected and removed', async () => {
  const ui = await open(); await ui.signIn('owner@x.test'); await ui.goto(`/projects/${project}?tab=value`);
  await ui.click('تسجيل المقايسة'); await ui.fill('amount', '1000'); await ui.click('حفظ', 'dialog'); await ui.closed();
  await ui.click('تعديل: المقايسة الأصلية'); await ui.fill('amount', '500000'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/500,000/, '.figures');
  await ui.click('تعديل: أتعاب الإشراف'); await ui.fill('supervisionFee', '25000'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/525,000/, '.figures');
  await remove(ui, 'حذف: المقايسة الأصلية'); await ui.sees(/لسه مفيش مقايسة/);
  await ui.click('الإنجاز', '.tabs'); await ui.click('تسجيل إنجاز'); await ui.fill('percent', '40'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.click('تعديل: 40%'); await ui.fill('percent', '45'); await ui.click('حفظ', 'dialog'); await ui.closed(); await remove(ui, 'حذف: 45%'); await ui.sees(/لسه مفيش نسبة إنجاز/);
  await ui.click('التكلفة', '.tabs'); await ui.click('بند متوقع'); await ui.choose('workItemId', 'كهرباء'); await ui.fill('materials', '700'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/700/, 'table'); await remove(ui, 'حذف: كهرباء'); await ui.sees(/حدد التكلفة المتوقعة/);
  assert.deepEqual(ui.problems, []);
});
test('statements and contracts can be corrected and removed', async () => {
  const id = await add('/contracts', { projectId: project, partyId: contractor, workItemId: 3, lines: [{ description: 'محارة', unit: 'م', qty: 100, rate: 50_00 }] });
  const ui = await open(); await ui.signIn('acc@x.test'); await ui.goto('/contracts/' + id);
  await ui.click('تعديل', '.page-head'); await ui.fill('lines.0.rate', '60'); await ui.click('سطر جديد', 'dialog'); await ui.fill('lines.1.description', 'بياض'); await ui.fill('lines.1.qty', '10'); await ui.fill('lines.1.rate', '5'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/6,050/, '.figures');
  await ui.click('مستخلص جديد'); await ui.fill('lines.0.qty', '10'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.click('تعديل: مستخلص 1'); await ui.fill('lines.0.qty', '20'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/1,200/, '.figures');
  await remove(ui, 'حذف: مستخلص 1'); await ui.sees(/سجل الكميات المنفذة/); await remove(ui, 'حذف العقد؟'); await ui.sees(/لسه مفيش عقود/); assert.deepEqual(ui.problems, []);
});
test('a balance from before 2026 is explained on the project and the client; one supplier debt is filled in', async () => {
  await api.put('/openings', { kind: 'CLIENT', targetId: project, amount: 70_000_00, was: 0 }); await transaction('SUPPLIER_INVOICE', 900_00, { projectId: project, workItemId: 1, partyId: supplier });
  const ui = await open(); await ui.signIn('owner@x.test'); for (const p of [`/projects/${project}`, `/clients/${client}`]) { await ui.goto(p); await ui.sees(/70,000[\s\S]*من قبل 2026/, 'main'); } await ui.shot('client-card');
  await ui.goto('/parties/' + supplier); await ui.click('سداد'); await ui.page.waitForFunction(() => document.querySelector<HTMLInputElement>('[name=debt]')?.value.includes('الأسمنت')); assert.deepEqual(ui.problems, []);
});
test('a long statement prints from the first page', async () => {
  const id = await add('/contracts', { projectId: project, partyId: contractor, workItemId: 5, lines: Array.from({ length: 30 }, (_, i) => ({ description: 'أعمال رقم ' + (i + 1), unit: 'م', qty: 100, rate: 50_00 })) });
  const { lines } = (await api.get('/contracts/' + id)).body; const saved = await api.post(`/contracts/${id}/statements`, { date: '2026-12-10', lines: lines.map((l: { id: number }, i: number) => ({ lineId: l.id, qty: i % 4 ? 5 : 0, payout: 80 })) }); assert.ok(saved.status < 300, JSON.stringify(saved.body));
  const ui = await open(); await ui.signIn('acc@x.test'); await ui.goto('/contracts/' + id); await ui.click('مستخلص 1', 'table'); await ui.sees(/أعمال رقم 30/);
  const pdf = Buffer.from(await ui.page.pdf({ preferCSSPageSize: true })), pages = pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)!.length; if (process.env.SHOTS) fs.writeFileSync(process.env.SHOTS + '/statement.pdf', pdf);
  assert.ok(pages <= 3, pages + ' pages'); assert.deepEqual(ui.problems, []);
});
