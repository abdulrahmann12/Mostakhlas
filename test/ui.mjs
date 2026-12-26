// Browser walk-through. Usage: node test/ui.mjs <url> <screenshot folder> <books|build|manage|mobile|newyear> [saved state file]
// Every part resets the demo data, so give each its own server when running them together.
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
const [url, out, part, saved] = process.argv.slice(2);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => m.type() === 'error' && !/status of 422/.test(m.text()) && errors.push(m.text()));
page.setDefaultTimeout(6000); page.setDefaultNavigationTimeout(20000);
if (part === 'newyear') await page.evaluateOnNewDocument(() => { const R = Date, now = R.UTC(2027, 0, 10, 9); globalThis.Date = class extends R { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }; });
if (saved && !url.startsWith('http')) await page.evaluateOnNewDocument((s) => { if (!localStorage.getItem('sites-finance-demo-v1')) localStorage.setItem('sites-finance-demo-v1', s); }, fs.readFileSync(saved, 'utf8'));
const wait = async (ms = 60) => { await new Promise((r) => setTimeout(r, ms)); if (url.startsWith('http')) await page.waitForNetworkIdle({ idleTime: 25, timeout: 5000 }); };
const text = (sel = 'main') => page.$eval(sel, (e) => e.innerText);
const TOP = 'dialog:last-of-type';
const click = async (label, scope = 'body') => {
  const h = await page.evaluateHandle((l, sc) => [...document.querySelectorAll(sc)].flatMap((r) => [...r.querySelectorAll('button, a, summary')]).filter((b) => b.checkVisibility() && (!b.closest('[popover]') || b.closest(':popover-open'))).findLast((b) => (b.innerText.trim() || b.ariaLabel) === l || b.ariaLabel === l), label, scope);
  assert.ok(h.asElement(), 'no button ' + label); await h.asElement().click(); await wait();
};
const goto = async (h) => { await page.evaluate((x) => { location.hash = x; }, h); await wait(); };
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const fill = async (id, v) => { await page.click('#' + id, { count: 3 }); await page.keyboard.press('Backspace'); await page.type('#' + id, String(v)); };
const choose = async (id, v) => { await page.click('#' + id); await page.type('#' + id, v); await wait(40); await page.keyboard.press('Enter'); await wait(150); };
const num = (sel) => page.$eval(sel, (e) => Number(e.innerText.replace(/,/g, '')));
const cash = async () => { await goto('home'); return num('a[href="#ledger-cash"] .num'); };
let width = 0;
const size = async (w) => { width = w; await page.setViewport({ width: w, height: w < 500 ? 844 : 900, isMobile: w < 500, hasTouch: w < 500 }); await wait(); };
const fits = async (n) => { const a = await page.evaluate(() => document.documentElement.scrollWidth); assert.ok(a <= width, `${n} overflows ${a} > ${width}`); };
const role = async (id) => { await page.evaluate(() => 0); await page.select('#role', id); await wait(); };
const closed = async () => { try { await page.waitForFunction(() => !document.querySelector('dialog'), { timeout: 4000 }); } catch { throw new Error('dialog still open: ' + await text(TOP)); } };
const reset = async () => { await goto('setup-items'); await click('إرجاع البيانات', 'main'); await click('إرجاع البيانات', TOP); await closed(); await goto('home'); };

const parts = {
  async books() {
    const start = await cash(); await shot('d-home');
    await click('حركة جديدة'); assert.ok(await page.$eval('dialog .tabs', (e) => e.offsetHeight) >= 40);
    await click('تسجيل الحركة'); assert.match(await text('dialog'), /اكتب المبلغ/);
    await page.type('#amount', '5000'); await choose('project', 'فيلا'); await choose('item', 'دهان'); await fill('desc', '<b>رولات</b>'); await wait(); await shot('d-form');
    await click('تسجيل وإضافة تاني'); await page.type('#amount', '100'); await fill('desc', 'فرش'); await click('تسجيل الحركة'); await closed();
    assert.equal(await cash(), start - 5100, 'two expenses in one go');
    // edit the amount: reversed and replaced
    await goto('ledger-cash'); await click('<b>رولات</b>'); await shot('d-tx'); await click('تعديل'); await page.click('#amount', { count: 3 }); await page.type('#amount', '7000'); await click('حفظ التعديل'); await closed();
    assert.equal(await cash(), start - 7100, 'edit moves cash by the difference');
    await goto('ledger-cash'); assert.equal((await text()).match(/<b>رولات<\/b>/g).length, 1, 'ledger shows the edited entry once');
    await click('<b>رولات</b>'); assert.match(await text('dialog'), /سجل التعديلات[\s\S]*5,000[\s\S]*7,000/); await shot('d-history');
    await click('إلغاء الحركة'); await click('تأكيد الإلغاء'); assert.equal(await cash(), start - 100, 'cancel restores cash');
    await goto('custody'); await shot('d-custody'); await page.click('.rows input[type=checkbox]'); await click('اعتماد المحدد (2)'); await wait(); assert.match(await text(), /اعتماد المحدد \(1\)|اعتماد المحدد \(0\)/);
    await click('حركة جديدة'); await click('قبض'); await page.type('#amount', '114000'); await choose('project', 'مقر'); await wait(); assert.match(await text('.effect'), /14,000/); await click('تسجيل الحركة');
    await goto('reports-vat'); assert.match(await text(), /114,000/);
    // unsaved data is protected
    await click('حركة جديدة'); await page.type('#amount', '9'); await page.keyboard.press('Escape'); await wait(); assert.match(await text('dialog'), /ما اتحفظتش/); await click('تجاهل البيانات'); await closed();
    await page.keyboard.down('Control'); await page.keyboard.press('KeyK'); await page.keyboard.up('Control'); await wait(); await page.type('#palette', 'رجب'); await wait(); await shot('d-search'); await page.keyboard.press('Enter'); await wait(); assert.match(await text(), /رجب للمحارة/);
    await goto('people'); await fill('people-search', 'اشرف'); await wait(); assert.match(await text(), /أشرف للدهانات/);
    await goto('ledger'); await fill('search', 'فاتوره كهربا'); await wait(); assert.match(await text(), /فاتورة كهرباء/);
    await click('بحث', 'aside'); await page.type('#palette', 'اشرف'); await wait(); assert.match(await text('.palette'), /أشرف للدهانات/); await page.keyboard.press('Escape'); await closed();
    for (const h of ['ledger', 'projects', 'people', 'people-clients', 'people-suppliers', 'people-employees', 'party-c-adel', 'party-cl1', 'party-s-noor', 'reports-income', 'reports-balance', 'reports-admin', 'reports-trial', 'project-p2', 'project-p4', 'setup-log', 'statement-c1', 'statement-c2']) { await goto(h); await fits(h); assert.doesNotMatch(await text(), /حصل فيها مشكلة|NaN|Infinity|undefined/, h); await shot('d-' + h); }
  },
  async build() { // everything from nothing
    await goto('projects'); await click('مشروع جديد'); await fill('f-name', 'فيلا أكتوبر'); await choose('f-clientId', 'هالة نبيل'); await fill('f-boqAmount', '1000000'); await fill('f-fee', '100000'); await shot('d-new-project'); await click('إضافة', TOP); await closed();
    assert.match(await text(), /فيلا أكتوبر[\s\S]*1,100,000/); assert.doesNotMatch(await text(), /NaN|Infinity/); await shot('d-empty-project');
    const hash = await page.evaluate(() => location.hash.slice(1));
    await click('أول بند'); await choose('f-workItemId', 'زجاج'); await fill('f-materials', '50000'); await fill('f-labour', '20000'); await click('حفظ', TOP); await closed(); assert.match(await text(), /زجاج/);
    await click('إجراءات زجاج'); await shot('d-menu'); await click('تعديل المتوقع'); await fill('f-materials', '60000'); await fill('f-reason', 'سعر أعلى'); await click('حفظ', TOP); await closed(); assert.match(await text(), /سجل تعديلات المتوقع \(2\)/);
    await click('المقايسة'); await click('ملحق أو تعديل'); await click('تعديل', TOP); await fill('f-amount', '-100000'); await click('حفظ', TOP); await closed(); assert.match(await text(), /1,000,000/); await shot('d-boq');
    await click('الإنجاز'); await click('نسبة جديدة'); await fill('f-percent', '10'); await click('حفظ', TOP); await closed(); assert.match(await text(), /10%/);
    await click('المقاولون', 'main'); await click('عقد مقاول'); await choose('c-party', 'هاني للزجاج'); await choose('c-item', 'زجاج'); await fill('ld0', 'تركيب واجهات'); await fill('lq0', '100'); await fill('lr0', '200'); await click('سطر جديد'); await fill('ld1', 'سيليكون'); await fill('lq1', '50'); await fill('lr1', '20'); await shot('d-contract'); await click('إضافة العقد'); await closed();
    assert.match(await text(), /هاني للزجاج[\s\S]*21,000/); await shot('d-empty-statement');
    await click('أول مستخلص'); await page.type('dialog fieldset input', '40'); await click('حفظ المستخلص'); await closed(); assert.match(await text(), /7,200/);
    await click('إجراءات مستخلص 1'); await click('تعديل'); await page.click('dialog fieldset input', { count: 3 }); await page.type('dialog fieldset input', '50'); await click('حفظ المستخلص'); await closed(); assert.match(await text(), /9,000/);
    await click('دفعة'); await click('تسجيل الحركة'); await closed(); assert.match(await text(), /المستحق الآن\s*0/); await shot('d-paid-statement');
    await goto(hash); assert.match(await text(), /9,000/); await click('حركة جديدة'); await click('شراء آجل'); await page.type('#amount', '3000'); await choose('project', 'أكتوبر'); await choose('item', 'زجاج'); await choose('supplier', 'مخزن الزجاج'); await click('تسجيل الحركة'); await closed();
    await goto('projects'); await click('إجراءات فيلا أكتوبر'); await click('إقفال المشروع'); await click('إقفال', TOP); await closed(); await goto(hash); assert.match(await text(), /مقفول/); await click('إجراءات فيلا أكتوبر'); await click('فتح المشروع تاني'); assert.doesNotMatch(await text('.page-head'), /مقفول/);
    await goto('reports-balance'); assert.doesNotMatch(await text(), /NaN/);
  },
  async manage() { // settings and parties: add, edit, delete, archive, restore
    for (const [tab, add, extra] of [['items', 'بند جديد'], ['categories', 'نوع مصروف جديد'], ['accounts', 'عهدة جديدة']]) {
      await goto('setup-' + tab); await click(add); await fill('f-name', 'تجربة'); await click('إضافة', TOP); await closed(); assert.match(await text(), /تجربة/);
      await click('إجراءات تجربة'); await click('تعديل'); await fill('f-name', 'تجربة 2'); await click('حفظ التعديل'); await closed();
      await click('إجراءات تجربة 2'); await click('حذف'); await click('حذف', TOP); await closed(); assert.doesNotMatch(await text('.rows'), /تجربة/);
    }
    await goto('setup-items'); await click('إجراءات دهانات'); await click('أرشفة'); assert.match(await text(TOP), /مش هيتمسح/); await shot('d-confirm'); await click('أرشفة', TOP); await closed(); assert.match(await text(), /الأرشيف/);
    await click('حركة جديدة'); await page.type('#amount', '10'); await choose('project', 'فيلا'); await page.click('#item'); await wait(); assert.doesNotMatch(await text('#item-list'), /دهانات/); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await wait(); await click('تجاهل البيانات');
    await click('إجراءات دهانات'); await click('استرجاع');
    await goto('setup-users'); await click('مستخدم جديد'); await click('مهندس'); await fill('f-name', 'هند'); await click('شقة الشيخ زايد', TOP); await shot('d-user'); await click('إضافة', TOP); await closed(); await shot('d-settings-users');
    const id = await page.$$eval('#role option', (o) => o.at(-1).value); await role(id); assert.match(await text(), /شقة الشيخ زايد/); assert.doesNotMatch(await text(), /فيلا التجمع/); await role('u1');
    for (const [tab, add] of [['clients', 'عميل جديد'], ['suppliers', 'مورد جديد'], ['contractors', 'مقاول جديد'], ['employees', 'موظف جديد']]) {
      await goto('people-' + tab); await click(add); await fill('f-name', 'تجربة'); await fill('f-phone', '0100'); await click('إضافة', TOP); await closed(); await click('تجربة'); assert.match(await text(), /0100/);
      await click('إجراءات تجربة'); await click('حذف'); await click('حذف', TOP); await closed(); assert.doesNotMatch(await text(), /تجربة\n/);
    }
    await role('u2'); await goto('setup-items'); assert.doesNotMatch(await text(), /المستخدمون/); await role('u1');
    await goto('setup-log'); assert.match(await text(), /أضاف مستخدم: هند/); await shot('d-log');
  },
  async mobile() {
    await size(390);
    for (const h of ['home', 'ledger-cash', 'projects', 'project-p1', 'custody', 'reports-income', 'statement-c4', 'people', 'party-cl1', 'setup-users']) { await goto(h); await fits('m ' + h); await shot('m-' + h); }
    await goto('home'); await click('المزيد'); await shot('m-more'); await click('التقارير', TOP); assert.match(await text(), /الأرباح والخسائر/); await closed();
    await click('حركة جديدة', '.dock'); await fits('m form'); await page.click('#project'); await wait(); await shot('m-form'); await page.keyboard.press('Escape'); await click('إغلاق', TOP); await closed();
    await goto('projects'); await click('مشروع جديد'); await fits('m project'); await shot('m-new-project'); await click('إغلاق', TOP);
    await goto('people'); await goto('statement-c1'); await click('إجراءات العقد'); await click('تعديل العقد'); await fits('m contract'); await shot('m-contract'); await click('إغلاق', TOP);
    await role('u3'); await fits('m holder'); await shot('m-holder');
    const left = await num('.hero .num'); await click('تسجيل مصروف'); await page.type('#amount', '120'); await choose('project', 'فيلا'); await choose('item', 'دهان'); await fill('desc', 'فرش'); await wait();
    assert.equal(await num('.effect .num'), left - 120, 'form and home agree'); await click('إرسال للمراجعة'); await closed(); assert.equal(await num('.hero .num'), left - 120);
    const row = async () => { const h = await page.evaluateHandle(() => [...document.querySelectorAll('button.row')].find((b) => b.innerText.includes('فرش\n'))); await h.asElement().click(); await wait(); };
    await row(); await click('تعديل'); await page.click('#amount', { count: 3 }); await page.type('#amount', '200'); await wait(); assert.equal(await num('.effect .num'), left - 200); await click('حفظ التعديل'); await closed(); assert.equal(await num('.hero .num'), left - 200);
    await row(); await shot('m-draft'); await click('حذف'); await click('حذف', TOP); await closed(); assert.equal(await num('.hero .num'), left);
    await role('u4'); await shot('m-engineer'); await goto('project-p1'); assert.doesNotMatch(await text(), /الربح|قيمة العقد|دفعة من العميل/); await click('الحركات', 'main'); assert.doesNotMatch(await text(), /دفعة من العميل/); await goto('project-p2'); assert.match(await text(), /مشروعاتي/);
    await goto('home'); await page.focus('#range-p1'); await page.keyboard.press('ArrowLeft'); await click('حفظ النسبة'); assert.match(await text(), /79%/); await role('u1');
  },
  async newyear() {
    const cost = async () => { await goto('reports-income'); return Number((await page.$$eval('.figures .num', (e) => e[1].innerText)).replace(/,/g, '')); };
    const was = await cost();
    await click('حركة جديدة'); await page.type('#amount', '5000'); await choose('project', 'فيلا'); await choose('item', 'دهان'); await click('تسجيل الحركة'); await closed();
    assert.equal(await cost(), was + 5000, 'January expense is in the income report'); await goto('home'); await shot('n-home');
  },
};
try {
await size(1280); await page.goto(url, { waitUntil: 'load' }); await page.waitForSelector('main h1');
if (saved) { for (const h of ['home', 'project-p1', 'reports-balance']) { await goto(h); assert.doesNotMatch(await text(), /حصل فيها مشكلة/); } }
await reset();
await parts[part](); await size(1280); await reset(); assert.deepEqual(errors, []); console.log('passed:', part, url.slice(0, 30)); }
catch (e) { await shot('fail-' + part); console.log('FAILED', part, url.slice(0, 30), e.message.slice(0, 300), (e.stack.match(/ui\.mjs:\d+:\d+/g) || []).join(' '), errors.join('|').slice(0, 400)); process.exitCode = 1; }
await browser.close();
