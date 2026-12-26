import assert from 'node:assert/strict';
import test from 'node:test';
import { open } from './browser.ts';
import { project, transaction } from './seed.ts';

const at = `/projects/${project}`;

test('a project from its first BOQ to profit', async () => {
  const ui = await open(); await ui.signIn('acc@x.test'); await ui.goto('/projects'); await ui.click('فيلا التجمع', 'table'); await ui.sees(/سجل المقايسة عشان/); await ui.shot('project-new');
  await ui.click('قيمة العقد', '.tabs'); await ui.click('تسجيل المقايسة'); await ui.click('حفظ', 'dialog'); await ui.sees(/الخانة دي مطلوبة/, 'dialog'); await ui.fill('amount', '900000'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/800,000/, '.figures');
  await ui.click('ملحق أو تعديل'); await ui.click('تعديل', 'dialog'); await ui.fill('amount', '-20000'); await ui.fill('note', 'إلغاء رخام'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/880,000/, '.figures'); await ui.shot('project-value');
  await ui.click('الإنجاز', '.tabs'); await ui.click('تسجيل إنجاز'); await ui.fill('percent', '101'); await ui.click('حفظ', 'dialog'); await ui.page.waitForSelector('dialog .field-error, dialog [aria-invalid=true]'); await ui.date('date', '2026-12-10'); await ui.fill('percent', '25'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/220,000/, '.figures'); await ui.shot('project-progress');
  await ui.click('التكلفة', '.tabs'); await ui.click('بند متوقع'); await ui.choose('workItemId', 'محار'); await ui.fill('materials', '10000'); await ui.fill('labour', '5000'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/15,000/, 'table');
  await ui.click('تسجيل مصروف'); await ui.page.waitForSelector('[name=amount]'); await ui.page.type('[name=amount]', '16000'); await ui.choose('workItemId', 'محار'); await ui.fill('description', 'أسمنت'); await ui.sees(/هيعدّي المتوقع/, 'dialog .effect'); await ui.shot('project-over-budget'); await ui.click('تسجيل الحركة', 'dialog'); await ui.closed();
  await ui.sees(/16,000/, 'table'); await ui.page.click('[aria-label^="تعديل المتوقع"]'); await ui.fill('materials', '20000'); await ui.fill('reason', 'سعر الأسمنت زاد'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.page.click('details.note summary'); await ui.sees(/سعر الأسمنت زاد/); await ui.shot('project-card');
  await ui.page.click('table .number-link'); await ui.sees(/أسمنت/, 'table'); assert.match(ui.page.url(), /item=\d+/); await ui.shot('project-drill');
  assert.deepEqual(ui.problems, []);
});
test('an engineer on a phone records progress and never sees prices or profit', async () => {
  const office = await open(); await office.signIn('owner@x.test'); await office.goto(at); await office.click('اختيار المهندسين'); await office.click('مهندس تجريبي', 'dialog'); await office.shot('project-team'); await office.click('حفظ', 'dialog'); await office.closed(); await office.sees(/مهندس تجريبي/);
  const ui = await open(390); await ui.signIn('eng@x.test'); await ui.sees(/فيلا التجمع/); await ui.fits('home'); await ui.shot('phone-engineer-home'); assert.doesNotMatch(await ui.text(), /الشروق/);
  await ui.click('تسجيل إنجاز'); await ui.fill('percent', '30'); await ui.fits('progress'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/30%/);
  await ui.click('فيلا التجمع'); await ui.sees(/من 20,000/); assert.ok(await ui.page.$('td[data-label="خامات"]'), 'numbers keep their labels on a phone'); await ui.fits('card'); await ui.shot('phone-engineer-card', true); assert.doesNotMatch(await ui.text('main'), /الربح|دفع العميل|قيمة العقد|باقي على العقد/); assert.equal((await ui.page.$$('main a[href*="/transactions"]')).length, 0);
  await ui.goto('/contracts'); await ui.sees(/مالكش صلاحية/); assert.deepEqual([...ui.problems, ...office.problems], []);
});
test('alerts are reviewed, dismissed with a reason, and limits change', async () => {
  for (const day of ['2026-12-05', '2026-12-06']) await transaction('PROJECT_EXPENSE', 777_00, { date: day, projectId: project, workItemId: 4, costType: 'MATERIALS', fromId: 1 }).catch(async () => { throw new Error('seed expense'); });
  const ui = await open(); await ui.signIn('owner@x.test'); await ui.sees(/مصروف ممكن يكون متكرر/); await ui.shot('home-alerts'); await ui.goto('/alerts'); await ui.sees(/متكرر/); await ui.shot('alerts');
  await ui.click('مصروف ممكن يكون متكرر'); await ui.sees(/777/, 'dialog'); await ui.click('إغلاق', 'dialog'); await ui.closed();
  await ui.click('تجاهل: مصروف ممكن يكون متكرر'); await ui.click('حفظ', 'dialog'); await ui.sees(/الخانة دي مطلوبة/, 'dialog'); await ui.fill('reason', 'يومين مختلفين'); await ui.click('حفظ', 'dialog'); await ui.closed(); await ui.sees(/اللي اتجاهلت/); await ui.page.click('details summary'); await ui.sees(/يومين مختلفين/);
  await ui.click('حدود التنبيهات'); await ui.fill('budgetPercent', '70'); await ui.shot('alert-limits'); await ui.click('حفظ', 'dialog'); await ui.closed(); assert.deepEqual(ui.problems, []);
});
