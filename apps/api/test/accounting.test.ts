import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import type { ClosingPreview, FinancialStatement, LedgerAccount, StatementKey } from '@mostakhlas/shared';
import { Browser, addUser, pool, setToday, signIn } from './setup.ts';

await setToday('2026-03-20');
await addUser('owner@x.test', 'ADMIN'); await addUser('acc@x.test', 'ACCOUNTANT'); await addUser('eng@x.test', 'ENGINEER'); const holderId = await addUser('holder@x.test', 'CUSTODY');
const [owner, acc, eng, holder] = await Promise.all(['owner', 'acc', 'eng', 'holder'].map((n) => signIn(n + '@x.test'))) as [Browser, Browser, Browser, Browser];

const made = async (path: string, body: object, by = owner) => { const r = await by.post(path, body); assert.equal(r.status, 201, path + JSON.stringify(r.body)); return r.body.id as number; };
const done = async (r: Promise<{ status: number; body: any }>) => { const x = await r; assert.ok(x.status < 300, x.status + JSON.stringify(x.body)); return x.body; };
const refused = async (r: Promise<{ status: number; body: any }>, status: number, code: string) => { const x = await r; assert.equal(x.status, status, JSON.stringify(x.body)); assert.equal(x.body.fields ? Object.values(x.body.fields)[0] : x.body.code, code); };
const client = await made('/clients', { name: 'عميل' }), supplier = await made('/parties', { name: 'مورد', type: 'SUPPLIER' });
const project = (name: string, more = {}) => made('/projects', { name, clientId: client, contractType: 'FIXED', supervisionFee: 0, supervisionRate: 0, vatEnabled: false, ...more });
const villa = await project('فيلا', { vatEnabled: true, supervisionFee: 10_000_00 }), shop = await project('محل', { contractType: 'PERCENTAGE', supervisionRate: 10 }), old = await project('قديم'), bare = await project('من غير مقايسة');
const boxes = (await owner.get('/cash-accounts/balances')).body, box = (type: string) => boxes.find((a: any) => a.type === type).id as number, bank = box('BANK'), cash = box('MAIN_CASH');
const custody = await made('/cash-accounts', { name: 'عهدة', holderUserId: holderId });
const add = (type: string, date: string, amount: number, more = {}, by = owner) => made('/transactions', { type, amount, date, requestKey: randomUUID(), ...more }, by);
const spend = (projectId: number, date: string, amount: number, more = {}) => ({ type: 'PROJECT_EXPENSE', date, amount, projectId, workItemId: 3, costType: 'MATERIALS', fromId: cash, requestKey: randomUUID(), ...more });
await owner.put('/openings', { kind: 'CASH', targetId: bank, amount: 500_000_00, was: 0 }); await owner.put('/openings', { kind: 'CLIENT', targetId: old, amount: 1_000_00, was: 0 });
await done(owner.post(`/projects/${villa}/boq`, { kind: 'ORIGINAL', date: '2026-01-05', amount: 190_000_00 })); await done(owner.post(`/projects/${old}/boq`, { kind: 'ORIGINAL', date: '2025-06-01', amount: 100_000_00 }));
const accounts = async (): Promise<LedgerAccount[]> => (await acc.get('/accounting/accounts')).body, code = async (c: string) => (await accounts()).find((a) => a.code === c)!.id;
const q1 = { from: '2026-01-01', to: '2026-03-31' }, q2 = { from: '2026-04-01', to: '2026-06-30' };

const state = async (): Promise<ClosingPreview> => (await acc.get('/accounting/periods')).body.next;
const close = async (more = {}) => { const { year, quarter, total } = await state(); return acc.post('/accounting/periods/close', { year, quarter, total, ...more }); };
const statement = async (key: StatementKey, range: { from?: string; to?: string } = {}): Promise<FinancialStatement> => done(acc.get(`/accounting/statements/${key}?${new URLSearchParams(range)}`));
const value = (s: FinancialStatement, label: string, column = 0, table = 0) => s.tables[table]!.lines.find((l) => l.label === label || l.code === label || l.name === label)?.amounts[column] ?? 0;
/** Whatever the date, the books agree with themselves. */
async function agree(range: { from?: string; to?: string }) {
  const [b, t, c, i] = await Promise.all([statement('balance', range), statement('trial', range), statement('cashFlow', range), statement('income', range)]), at = JSON.stringify(range);
  assert.equal(value(b, 'totalAssets'), value(b, 'liabilitiesAndEquity'), 'balance sheet ' + at);
  assert.equal(value(t, 'total', 0), 0, 'opening ' + at); assert.equal(value(t, 'total', 1), value(t, 'total', 2), 'movement ' + at); assert.equal(value(t, 'total', 3), value(t, 'total', 4), 'closing ' + at);
  const held = Number((await pool.query('SELECT coalesce(sum(l.debit - l.credit), 0) * 100 v FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id JOIN cash_accounts c ON c.account_id = l.account_id WHERE e.date <= $1', [range.to ?? '2099-12-31'])).rows[0].v);
  assert.equal(value(c, 'closingCash'), held, 'cash ' + at); assert.equal(value(c, 'openingCash') + value(c, 'net'), held);
  if (i.tables[1]) assert.equal(value(i, 'total', 3, 1), value(i, 'grossProfit'), 'projects add up to the company ' + at);
  return { b, t, c, i };
}
const card = async (id: number) => (await acc.get(`/projects/${id}/card`)).body.office.figures;

await add('CLIENT_RECEIPT', '2026-01-10', 114_000_00, { projectId: villa }); await add('CLIENT_RECEIPT', '2026-01-11', 20_000_00, { projectId: shop }); await add('BANK_TO_CASH', '2026-01-12', 90_000_00); await add('CUSTODY_ISSUE', '2026-01-12', 5_000_00, { custodyId: custody });
await done(owner.post('/transactions', spend(villa, '2026-01-20', 20_000_00))); await done(owner.post('/transactions', spend(shop, '2026-02-02', 3_333_33, { costType: 'LABOUR' }))); await done(owner.post('/transactions', spend(bare, '2026-02-03', 700_00)));
await add('SUPPLIER_INVOICE', '2026-02-10', 8_000_00, { projectId: villa, workItemId: 3, partyId: supplier }); await add('SUPPLIER_PAYMENT', '2026-03-01', 3_000_00, { projectId: villa, partyId: supplier, fromId: bank }); await add('ADMIN_EXPENSE', '2026-02-15', 1_500_00, { categoryId: 1, fromId: cash });
await done(owner.post(`/projects/${villa}/progress`, { date: '2026-02-28', percent: 25 })); await done(owner.post(`/projects/${old}/progress`, { date: '2026-03-01', percent: 60 }));

test('manual entries: balanced, only some accounts, shown wherever cash is shown', async () => {
  const [assets, bankId, vat, wear, worn, clients, rent] = await Promise.all([code('1500'), code('1100'), code('2200'), code('6950'), code('1590'), code('1200'), code('6000001')]);
  const entry = (lines: object[], more = {}) => ({ date: '2026-03-05', description: 'شراء معدات', lines, requestKey: randomUUID(), ...more });
  const buy = entry([{ accountId: assets, debit: 12_000_00 }, { accountId: bankId, credit: 12_000_00 }]);
  await refused(acc.post('/accounting/journal', entry([{ accountId: assets, debit: 5 }, { accountId: bankId, credit: 4 }])), 422, 'unbalanced');
  await refused(acc.post('/accounting/journal', entry([{ accountId: assets, debit: 5, credit: 5 }, { accountId: bankId, credit: 5 }])), 422, 'one_side');
  await refused(acc.post('/accounting/journal', entry([{ accountId: clients, debit: 5 }, { accountId: bankId, credit: 5 }])), 422, 'invalid');
  const custodyAccount = (await accounts()).find((a) => a.name === 'عهدة')!; assert.equal(custodyAccount.manual, false);
  for (const by of [eng, holder]) assert.equal((await by.post('/accounting/journal', buy)).status, 403);
  const id = await made('/accounting/journal', buy, acc); assert.equal(await made('/accounting/journal', buy, acc), id, 'sent twice, saved once');
  await made('/accounting/journal', entry([{ accountId: wear, debit: 1_000_00 }, { accountId: worn, credit: 1_000_00 }], { description: 'إهلاك' }), acc);
  const wrong = await made('/accounting/journal', entry([{ accountId: rent, debit: 50_00 }, { accountId: vat, debit: 25_00 }, { accountId: bankId, credit: 75_00 }], { description: 'غلط' }), acc);
  const lines = (await acc.get(`/cash-accounts/${bank}/statement`)).body; assert.ok(lines.items.some((r: any) => r.transaction === null && r.description === 'شراء معدات' && r.change === -12_000_00)); assert.equal(lines.closing, (await acc.get('/cash-accounts/balances')).body.find((a: any) => a.id === bank).balance);
  const ledger = await done(acc.post('/reports/run', { dataset: 'ledger', columns: ['description', 'entry', 'moneyOut', 'balance'], group: [], across: null, filters: [{ field: 'account', values: [bank] }], sort: null, period: { preset: 'all', from: null, to: null }, chart: false }));
  assert.ok(ledger.rows.some((r: any) => r.cells[0] === 'شراء معدات' && r.cells[1] === 'MANUAL' && r.cells[2] === 12_000_00));
  await done(acc.post(`/accounting/journal/${wrong}/cancel`)); await refused(acc.post(`/accounting/journal/${wrong}/cancel`), 409, 'stale');
  const { c } = await agree({ from: '2026-01-01', to: '2026-03-31' }); assert.equal(value(c, 'investing'), -12_000_00); assert.equal(value(c, 'CLIENT_RECEIPT'), 134_000_00); assert.equal(value(c, 'taxes'), 0, 'cancelled in the same period');
  const list = (await acc.get(`/accounting/journal?accountId=${bankId}&kind=MANUAL`)).body; assert.equal(list.total, 3); assert.equal(list.items.find((x: any) => x.id === wrong).reversedById !== null, true);
});
test('own accounts: added, renamed, kept when used', async () => {
  const id = await made('/accounting/accounts', { name: 'سيارات', type: 'ASSET' }, acc); await refused(acc.post('/accounting/accounts', { name: 'سيارات', type: 'ASSET' }), 422, 'duplicate');
  await done(acc.put(`/accounting/accounts/${id}`, { name: 'عربيات', nameEn: 'Cars', type: 'ASSET', version: 1 })); await refused(acc.put(`/accounting/accounts/${id}`, { name: 'x', type: 'ASSET', version: 1 }), 409, 'stale'); await refused(acc.put(`/accounting/accounts/${id}`, { name: 'x', type: 'EXPENSE', version: 2 }), 422, 'locked');
  const loan = await code('2300'), entry = await made('/accounting/journal', { date: '2026-03-06', description: 'قرض عربية', requestKey: randomUUID(), lines: [{ accountId: id, debit: 9_00 }, { accountId: loan, credit: 9_00 }] }, acc);
  await refused(acc.del(`/accounting/accounts/${id}`), 409, 'account_used'); await done(acc.post(`/accounting/journal/${entry}/cancel`)); assert.equal((await acc.del(`/accounting/accounts/${await code('1500')}`)).status, 404, 'a main account is not ours to delete');
});
test('statements agree with each other before anything is closed', async () => {
  const { i, b } = await agree(q1); // villa: 200,000 x 25%. shop: 3,333.33 + 10%. old: 60%. bare: not known.
  assert.equal(value(i, 'projectRevenue'), 50_000_00 + 3_666_66 + 60_000_00); assert.equal(value(i, 'projectRevenue'), i.unposted); assert.deepEqual(i.noValue, ['من غير مقايسة']);
  assert.equal(value(b, 'receivable'), 61_000_00 + 700_00 * 0, 'the old project: 1,000 from before and 60,000 earned'); assert.equal(value(b, 'advances'), 50_000_00 + 16_333_34); assert.equal(value(b, 'suppliers'), 5_000_00);
  for (const range of [{}, { to: '2026-02-14' }, { from: '2026-02-01', to: '2026-02-28' }, { from: '2026-03-01' }]) await agree(range);
  await refused(acc.get('/accounting/statements/income?from=2026-03-01&to=2026-02-01'), 422, 'period_order'); assert.equal((await acc.get('/accounting/statements/other')).status, 404); assert.equal((await eng.get('/accounting/statements/income')).status, 403);
});
test('closing: after the quarter, no drafts, old projects confirmed, and only by those who may', async () => {
  await refused(close(), 409, 'period_not_ended'); await setToday('2026-04-02');
  const draft = await made('/transactions', { type: 'ADMIN_EXPENSE', date: '2026-03-30', amount: 100_00, categoryId: 1, requestKey: randomUUID() }, holder);
  assert.equal((await state()).drafts, 1); await refused(close(), 409, 'drafts_waiting'); await done(acc.post('/transactions/approve', { items: [{ id: draft, version: 1 }] }));
  const p = await state(); assert.deepEqual(p.projects.map((x) => [x.name, x.amount, x.checks]).sort(), [['فيلا', 50_000_00, []], ['قديم', 60_000_00, ['startedBefore']], ['محل', 3_666_66, []], ['من غير مقايسة', 0, ['noValue']]].sort());
  await refused(close(), 409, 'old_projects'); await refused(close({ oldProjects: true, total: 1 }), 409, 'stale'); await refused(close({ oldProjects: true, quarter: 2 }), 409, 'stale'); assert.equal((await eng.post('/accounting/periods/close', { year: 2026, quarter: 1, total: 0 })).status, 403);
  const before = await agree(q1), cards = await Promise.all([villa, shop, old, bare].map(card)); await done(close({ oldProjects: true })); const after = await agree(q1);
  assert.equal(after.i.unposted, 0); assert.deepEqual(after.i.tables, before.i.tables, 'closing changes no number, it only posts it'); assert.deepEqual(after.b.tables, before.b.tables); assert.deepEqual(await Promise.all([villa, shop, old, bare].map(card)), cards);
  await agree({ from: '2026-02-01', to: '2026-02-28' });
});
test('nothing changes in a closed quarter', async () => {
  const closed = (p: Parameters<typeof refused>[0], status: number) => refused(p, status, 'period_closed');
  await closed(acc.post('/transactions', spend(villa, '2026-03-31', 5_00)), 422); await closed(acc.post('/transactions/preview', spend(villa, '2026-03-31', 5_00)), 422); await closed(holder.post('/transactions', { type: 'ADMIN_EXPENSE', date: '2026-03-31', amount: 5_00, categoryId: 1, requestKey: randomUUID() }), 422);
  const t = (await acc.get('/transactions?type=ADMIN_EXPENSE&from=2026-02-15&to=2026-02-15')).body.items[0], body = { type: t.type, date: t.date, amount: t.amount, categoryId: t.categoryId, fromId: t.fromId, version: t.version };
  await closed(acc.put('/transactions/' + t.id, { ...body, amount: 1_00 }), 409); await closed(acc.put('/transactions/' + t.id, { ...body, date: '2026-04-01' }), 409); await done(acc.put('/transactions/' + t.id, { ...body, description: 'إيجار فبراير' }));
  await closed(acc.post(`/projects/${villa}/boq`, { kind: 'ADDENDUM', date: '2026-03-01', amount: 5_00 }), 422); await closed(acc.post(`/projects/${villa}/progress`, { date: '2026-03-31', percent: 30 }), 422);
  const c = (await acc.get(`/projects/${villa}/card`)).body.office, entry = c.progress?.[0] ?? (await acc.get(`/projects/${villa}/card`)).body.progressEntries[0], boq = c.boq?.[0] ?? c.boqVersions[0];
  await closed(acc.del(`/projects/${villa}/progress/${entry.id}`), 409); await closed(acc.put(`/projects/${villa}/progress/${entry.id}`, { date: '2026-04-01', percent: 10, version: entry.version }), 409); await closed(acc.del(`/projects/${villa}/boq/${boq.id}`), 409);
  await closed(owner.put('/openings', { kind: 'CASH', targetId: bank, amount: 1, was: 500_000_00 }), 409); await closed(acc.post('/accounting/journal', { date: '2026-01-01', description: 'x', requestKey: randomUUID(), lines: [{ accountId: await code('1500'), debit: 5 }, { accountId: await code('1100'), credit: 5 }] }), 422);
  const p = (await acc.get('/projects?q=فيلا')).body.items[0]; await refused(acc.put('/projects/' + villa, { ...p, supervisionFee: 1 }), 422, 'fee_locked');
  await assert.rejects(pool.query("INSERT INTO journal_entries (date, kind, description, created_by) SELECT '2026-03-31', 'MANUAL', 'x', min(id) FROM users"), { code: 'MP001' });
});
test('a correction is dated today, and the closed quarter keeps its numbers', async () => {
  const before = await agree(q1), t = (await acc.get('/transactions?type=PROJECT_EXPENSE&from=2026-02-02&to=2026-02-02')).body.items[0]; await done(acc.post(`/transactions/${t.id}/cancel`));
  assert.deepEqual((await agree(q1)).i.tables, before.i.tables); assert.equal(value((await agree(q2)).i, 'labour'), 3_333_33); assert.equal((await state()).projects.find((x) => x.id === shop)!.amount, -3_666_66, 'its revenue comes back out as well');
});
test('reopened by the owner only, and closing again posts just the difference', async () => {
  const again = { year: 2026, quarter: 1, reason: 'فاتورة ناقصة' }; assert.equal((await acc.post('/accounting/periods/reopen', again)).status, 403); await refused(owner.post('/accounting/periods/reopen', { ...again, reason: '' }), 422, 'required'); await done(owner.post('/accounting/periods/reopen', again)); await refused(owner.post('/accounting/periods/reopen', again), 409, 'stale');
  await done(acc.post(`/projects/${villa}/progress`, { date: '2026-03-31', percent: 30 })); assert.equal((await state()).total, 10_000_00); await done(close());
  const rows = (await pool.query("SELECT sum(l.credit) v FROM journal_entries e JOIN journal_lines l ON l.entry_id = e.id WHERE e.kind = 'REVENUE' GROUP BY e.id ORDER BY e.id")).rows; assert.deepEqual(rows.map((r) => Number(r.v)), [113_666.66, 10_000]); await agree(q1);
  assert.match(JSON.stringify((await owner.get('/activity')).body.items.map((a: any) => [a.action, a.changes])), /فاتورة ناقصة/);
});
test('an entry sent while the quarter is being closed is either counted or refused', async () => {
  await setToday('2026-07-01'); await done(acc.post(`/projects/${villa}/progress`, { date: '2026-06-30', percent: 50 }));
  const [closing, ...posts] = await Promise.all([close(), ...Array.from({ length: 8 }, (_, i) => acc.post('/transactions', spend(shop, '2026-06-30', 1_000_00 + i)))]);
  if (closing.status !== 204) { assert.equal(closing.body.code, 'stale'); await done(close()); }
  const saved = posts.filter((r) => r.status === 201).length; for (const r of posts) if (r.status !== 201) assert.equal(r.body.fields?.date ?? r.body.code, 'period_closed');
  const { i } = await agree(q2); assert.equal(i.unposted, 0, `${saved} posted before the close, and their revenue with them`);
});
test('year end: profit moves to retained earnings and the project cards stay the same', async () => {
  await setToday('2027-01-03'); await done(close()); await done(acc.post('/transactions', spend(villa, '2026-11-05', 2_000_00))); await add('ADMIN_EXPENSE', '2026-12-20', 400_00, { categoryId: 1, fromId: cash });
  const year = { from: '2026-01-01', to: '2026-12-31' }, before = await agree(year), p = await state(), cards = await Promise.all([villa, shop, old].map(card));
  assert.equal(p.quarter, 4); assert.equal(p.yearProfit, value(before.i, 'netProfit')); await done(close());
  const after = await agree(year); assert.deepEqual(after.i.tables, before.i.tables); assert.deepEqual(after.t.tables, before.t.tables, 'the year can still be read'); assert.deepEqual(await Promise.all([villa, shop, old].map(card)), cards);
  assert.equal(value(after.b, 'unclosedProfit'), 0); assert.equal(value(after.b, '3100'), value(before.b, '3100') + p.yearProfit!); assert.equal(value(after.b, 'totalEquity'), value(before.b, 'totalEquity'));
  await done(acc.post('/transactions', spend(shop, '2027-01-02', 1_000_00))); const next = await agree({ from: '2027-01-01', to: '2027-03-31' }); assert.equal(value(next.i, 'projectRevenue'), 1_100_00); assert.equal(value(next.t, '5100', 0), 0, 'a new year starts from zero');
  // Reopened, corrected and closed again: only the correction moves.
  await done(owner.post('/accounting/periods/reopen', { year: 2026, quarter: 4, reason: 'مصروف ناقص' })); await agree(year); await add('ADMIN_EXPENSE', '2026-12-31', 250_00, { categoryId: 1, fromId: cash }); assert.equal((await state()).yearProfit, -250_00); await done(close());
  const last = await agree(year); assert.equal(value(last.b, '3100'), value(after.b, '3100') - 250_00); assert.equal(value(last.i, 'netProfit'), value(after.i, 'netProfit') - 250_00); for (const range of [{}, { to: '2026-08-15' }, { from: '2026-10-01', to: '2027-01-31' }]) await agree(range);
});
