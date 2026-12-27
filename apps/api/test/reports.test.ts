import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { type ReportDefinition, READY_REPORTS, type ReportResult, type SourceRow, buildReport, newReport, reportSchema, resolvePeriod } from '@mostakhlas/shared';
import { Browser, addUser, pool, signIn } from './setup.ts';

await addUser('owner@x.test', 'ADMIN'); await addUser('acc@x.test', 'ACCOUNTANT'); await addUser('acc2@x.test', 'ACCOUNTANT'); await addUser('eng@x.test', 'ENGINEER');
const limited = (await pool.query("INSERT INTO roles (name_ar, name_en, permissions) VALUES ('مراجع', 'Reviewer', '{reports.view,parties.view,contracts.view}') RETURNING id")).rows[0].id as number;
const reviewerId = await addUser('rev@x.test', 'ENGINEER'); await pool.query('UPDATE users SET role_id = $1 WHERE id = $2', [limited, reviewerId]);
const [owner, acc, acc2, eng, reviewer] = await Promise.all(['owner', 'acc', 'acc2', 'eng', 'rev'].map((n) => signIn(n + '@x.test'))) as [Browser, Browser, Browser, Browser, Browser];

const made = async (path: string, body: object) => { const r = await owner.post(path, body); assert.equal(r.status, 201, path + JSON.stringify(r.body)); return r.body.id as number; };
const ok = async (r: Promise<{ status: number; body: any }>) => { const x = await r; assert.ok(x.status < 300, x.status + JSON.stringify(x.body)); return x.body; };
const client = await made('/clients', { name: 'عميل' }), other = await made('/clients', { name: 'عميل تاني' });
const contractor = await made('/parties', { name: 'مقاول', type: 'CONTRACTOR' }), supplier = await made('/parties', { name: 'مورد', type: 'SUPPLIER' });
const project = (name: string, clientId: number, more = {}) => made('/projects', { name, clientId, location: '', contractType: 'FIXED', supervisionFee: 0, supervisionRate: 0, vatEnabled: false, ...more });
const villa = await project('فيلا', client, { vatEnabled: true }), shop = await project('محل', client, { contractType: 'PERCENTAGE', supervisionRate: 10 }), tower = await project('برج', other);
const accounts = (await owner.get('/cash-accounts/balances')).body, idOf = (type: string) => accounts.find((a: any) => a.type === type).id as number, cash = idOf('MAIN_CASH'), bank = idOf('BANK');
const plaster = 3, electric = 4;
const add = (type: string, date: string, amount: number, more = {}) => made('/transactions', { type, amount, date, requestKey: randomUUID(), ...more });
const spend = (projectId: number, date: string, amount: number, more = {}) => add('PROJECT_EXPENSE', date, amount, { projectId, workItemId: plaster, costType: 'MATERIALS', fromId: cash, ...more });

await owner.put('/openings', { kind: 'CASH', targetId: cash, amount: 7_000_00, was: 0 }); await owner.put('/openings', { kind: 'CLIENT', targetId: tower, amount: 900_00, was: 0 }); await owner.put('/openings', { kind: 'SUPPLIER', targetId: supplier, amount: 250_00, was: 0 });
await ok(owner.post(`/projects/${villa}/boq`, { kind: 'ORIGINAL', date: '2025-11-01', amount: 100_000_00 })); await ok(owner.post(`/projects/${villa}/boq`, { kind: 'ADDENDUM', date: '2026-04-05', amount: 20_000_00 }));
await ok(owner.post(`/projects/${villa}/progress`, { date: '2026-02-20', percent: 10 })); await ok(owner.post(`/projects/${villa}/progress`, { date: '2026-04-20', percent: 30 }));
await ok(owner.post(`/projects/${villa}/budget`, { workItemId: plaster, materials: 5_000_00, labour: 1_000_00 }));
await add('CLIENT_RECEIPT', '2026-02-10', 11_400_00, { projectId: villa }); await add('CLIENT_RECEIPT', '2026-04-10', 5_700_00, { projectId: villa }); await add('CLIENT_RECEIPT', '2026-03-10', 3_000_00, { projectId: shop });
await add('BANK_TO_CASH', '2026-02-11', 6_000_00); await spend(villa, '2026-02-12', 4_000_00); await spend(shop, '2026-03-12', 1_000_01, { workItemId: electric, costType: 'LABOUR' });
await add('SUPPLIER_INVOICE', '2026-03-15', 2_500_00, { projectId: villa, workItemId: plaster, partyId: supplier }); await add('SUPPLIER_PAYMENT', '2026-04-15', 1_000_00, { projectId: villa, partyId: supplier, fromId: cash });
const contract = await made('/contracts', { projectId: villa, partyId: contractor, workItemId: electric, lines: [{ description: 'أعمال', unit: 'م', qty: 100, rate: 50_00 }] }), line = (await owner.get('/contracts/' + contract)).body.lines[0].id;
for (const [date, qty] of [['2026-03-01', 20], ['2026-04-01', 30]] as const) await ok(owner.post(`/contracts/${contract}/statements`, { date, lines: [{ lineId: line, qty, payout: 90 }] }));
await add('CONTRACTOR_PAYMENT', '2026-03-05', 800_00, { projectId: villa, workItemId: electric, partyId: contractor, fromId: cash });
const [rent, salaries] = [1, 2]; await add('ADMIN_EXPENSE', '2026-01-31', 300_00, { categoryId: rent, fromId: cash }); await add('ADMIN_EXPENSE', '2026-03-01', 310_00, { categoryId: rent, fromId: cash }); await add('ADMIN_EXPENSE', '2026-03-31', 990_00, { categoryId: salaries, fromId: cash }); await add('BANK_FEE', '2026-03-31', 15_00);
// Edited: only the new amount counts. Cancelled in April: counts in March, and comes back in April.
const wrong = await spend(villa, '2026-03-20', 70_00); await ok(owner.put('/transactions/' + wrong, { type: 'PROJECT_EXPENSE', date: '2026-03-20', amount: 77_00, projectId: villa, workItemId: plaster, costType: 'MATERIALS', fromId: cash, version: 1 }));
const gone = await spend(villa, '2026-03-25', 600_00), goneOnce = await add('CONTRACTOR_PAYMENT', '2026-03-26', 100_00, { projectId: villa, workItemId: electric, partyId: contractor, fromId: cash });
for (const id of [gone, goneOnce]) {
  await ok(owner.post(`/transactions/${id}/cancel`)); // the cancel date is today, so it is moved to April here
  const c = await pool.connect(); try { await c.query("BEGIN; SET LOCAL session_replication_role = replica"); await c.query("UPDATE transactions SET cancelled_on = '2026-04-02' WHERE id = $1", [id]); await c.query("UPDATE journal_entries SET date = '2026-04-02' WHERE transaction_id = $1 AND kind = 'REVERSAL'", [id]); await c.query('COMMIT'); } finally { c.release(); }
}

const run = async (def: ReportDefinition, by = acc): Promise<ReportResult> => ok(by.post('/reports/run', def));
const dates = (from: string | null, to: string | null) => ({ period: { preset: 'custom' as const, from, to } });
const march = dates('2026-03-01', '2026-03-31'), april = dates('2026-04-01', '2026-04-30'), until = (to: string) => dates(null, to);
/** The table as plain objects, by field. */
const read = (r: ReportResult) => r.rows.map((row) => Object.fromEntries(r.columns.map((c, i) => { const v = row.cells[i]; return [c.spread ? ('total' in c.spread ? 'total' : String(c.spread.value)) : c.field, v && typeof v === 'object' ? v.name : v]; })) as Record<string, any>);
const total = (r: ReportResult, field: string) => r.totals![r.columns.findIndex((c) => c.field === field)];
const journal = async (codes: string[], from: string, to: string, extra = '') => Number((await pool.query(`SELECT coalesce(sum(l.debit - l.credit), 0) * 100 v FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id JOIN accounts a ON a.id = l.account_id WHERE a.code = ANY($1) AND e.date BETWEEN $2 AND $3 ${extra}`, [codes, from, to])).rows[0].v);
const COST = ['5100', '5200'], MOVES = ['date', 'type', 'entry', 'project', 'received', 'net', 'vat', 'spent', 'cost'];

test('for all periods, every report agrees with the cards and the journal', async () => {
  const p = await run(newReport({ dataset: 'projects', columns: ['project', 'value', 'paid', 'remaining', 'cost', 'revenue', 'profit', 'clientBalance', 'opening', 'progress', 'expected', 'periodPaid', 'periodCost', 'periodRevenue', 'periodProfit'] }));
  for (const row of p.rows) {
    const id = (row.cells[0] as { id: number }).id, f = (await acc.get(`/projects/${id}/card`)).body.office.figures;
    assert.deepEqual(row.cells.slice(1), [f.value, f.paid, f.remaining, f.cost, f.revenue, f.profit, f.clientBalance, f.opening, f.progress, f.expected, f.paid, f.cost, f.revenue, f.profit]);
  }
  assert.equal(p.rows.length, 3); assert.equal(total(p, 'cost'), await journal(COST, '2026-01-01', '2099-01-01')); assert.equal(total(p, 'progress'), null, 'a % is never added up'); assert.deepEqual(p.notes, ['gaps', 'opening']);
  const moves = await run(newReport({ dataset: 'movements', columns: MOVES })), list = (await acc.get('/transactions?pageSize=200')).body;
  assert.equal(total(moves, 'cost'), total(p, 'cost')); assert.equal(total(moves, 'net'), total(p, 'paid')); assert.equal(total(moves, 'vat'), -(await journal(['2200'], '2026-01-01', '2099-01-01'))); assert.equal(moves.rows.length, list.items.filter((t: any) => t.status === 'POSTED').length, 'cancelled entries and their reversals are out');
  const costs = await run(newReport({ dataset: 'costs', columns: ['project', 'workItem', 'materials', 'labour', 'cost'] })); assert.equal(total(costs, 'cost'), total(p, 'cost'));
  const k = await run(newReport({ dataset: 'contracts', columns: ['party', 'agreed', 'done', 'paid', 'due'] })), c = (await acc.get('/contracts/' + contract)).body; assert.deepEqual(k.rows[0]!.cells.slice(1), [c.agreed, c.value, c.paid, c.due]); assert.deepEqual([c.value, c.paid], [2_250_00, 800_00]);
  const s = await run(newReport({ dataset: 'suppliers', columns: ['project', 'invoiced', 'paid', 'due'] })); assert.deepEqual(read(s), [{ project: null, invoiced: 250_00, paid: 0, due: 250_00 }, { project: 'فيلا', invoiced: 2_500_00, paid: 1_000_00, due: 1_500_00 }]);
  const position = await run(newReport({ dataset: 'cash', columns: ['account', 'opening', 'moneyIn', 'moneyOut', 'closing'] })), balances = (await acc.get('/cash-accounts/balances')).body;
  for (const row of position.rows) assert.equal(row.cells[4], balances.find((b: any) => b.id === (row.cells[0] as { id: number }).id).balance);
  const lines = await run(newReport({ dataset: 'ledger', columns: ['account', 'entry', 'moneyIn', 'moneyOut', 'balance'], filters: [{ field: 'account', values: [cash] }] })), statement = (await acc.get(`/cash-accounts/${cash}/statement?pageSize=200`)).body;
  assert.equal(read(lines)[0]!.entry, 'OPENING'); assert.equal(read(lines).at(-1)!.balance, statement.closing); assert.equal(total(lines, 'moneyIn'), statement.in); assert.equal(total(lines, 'moneyOut'), statement.out); assert.equal(total(lines, 'balance'), null);
});
test('a cancelled entry counts in March and comes back in April; an edited one counts once', async () => {
  const only = { filters: [{ field: 'project', values: [villa] }] }, moves = (period: object) => run(newReport({ dataset: 'movements', columns: MOVES, ...only, ...period }));
  const m = await moves(march), a = await moves(april);
  assert.equal(total(m, 'cost'), await journal(COST, '2026-03-01', '2026-03-31', 'AND project_id = ' + villa)); assert.equal(total(m, 'cost'), (2_500 + 800 + 77 + 600 + 100) * 100);
  assert.equal(total(a, 'cost'), await journal(COST, '2026-04-01', '2026-04-30', 'AND project_id = ' + villa)); assert.equal(total(a, 'cost'), -700_00); assert.equal(read(a).filter((r) => r.entry === 'REVERSAL').length, 2);
  assert.equal(total(await moves(dates('2026-03-01', '2026-04-30')), 'cost'), (2_500 + 800 + 77) * 100, 'both in the period: neither is shown');
  const k = (period: object) => run(newReport({ dataset: 'contracts', columns: ['party', 'done', 'paid', 'due'], ...period })); assert.deepEqual(read(await k(until('2026-03-31')))[0], { party: 'مقاول', done: 900_00, paid: 900_00, due: 0 }); assert.deepEqual(read(await k(until('2026-04-30')))[0], { party: 'مقاول', done: 2_250_00, paid: 800_00, due: 1_450_00 });
});
test('a project on a date, and what changed in the period', async () => {
  const r = await run(newReport({ dataset: 'projects', columns: ['project', 'value', 'paid', 'cost', 'revenue', 'progress', 'periodPaid', 'periodCost', 'periodRevenue', 'periodProfit'], filters: [{ field: 'project', values: [villa] }], ...march }));
  const spent = 4_000_00 + (2_500 + 800 + 77 + 600 + 100) * 100, inMarch = spent - 4_000_00;
  assert.deepEqual(read(r)[0], { project: 'فيلا', value: 100_000_00, paid: 10_000_00, cost: spent, revenue: 10_000_00, progress: 10, periodPaid: 0, periodCost: inMarch, periodRevenue: 0, periodProfit: -inMarch }); assert.equal(r.totals, null, 'one row needs no total');
  const a = await run(newReport({ dataset: 'projects', columns: ['project', 'value', 'periodPaid', 'periodRevenue'], filters: [{ field: 'project', values: [villa] }], ...april })); assert.deepEqual(read(a)[0], { project: 'فيلا', value: 120_000_00, periodPaid: 5_000_00, periodRevenue: 36_000_00 - 10_000_00 });
  const c = await run(newReport({ dataset: 'cash', columns: ['account', 'opening', 'moneyIn', 'moneyOut', 'closing'], filters: [{ field: 'account', values: [bank] }], ...march })); assert.deepEqual(read(c)[0], { account: 'البنك', opening: 5_400_00, moneyIn: 3_000_00, moneyOut: 15_00, closing: 8_385_00 });
  const early = await run(newReport({ dataset: 'costs', columns: ['workItem', 'cost', 'left'], ...until('2026-02-28') })); assert.deepEqual(read(early), [{ workItem: 'محارة', cost: 4_000_00, left: 2_000_00 }]); assert.deepEqual(early.notes, ['budget'], 'expected cost is the current one, and the report says so');
});
test('group, spread, limit and sort', async () => {
  const admin = await run({ ...READY_REPORTS.admin, ...dates('2026-01-01', '2026-03-31') }); assert.deepEqual(read(admin), [{ category: 'مرتبات', '2026-01': null, '2026-03': 990_00, total: 990_00 }, { category: 'إيجار', '2026-01': 300_00, '2026-03': 310_00, total: 610_00 }]); assert.deepEqual(admin.totals, [null, 300_00, 1_300_00, 1_600_00]);
  const byClient = await run(READY_REPORTS.clients); assert.deepEqual(read(byClient).map((r) => r.client), ['عميل', 'عميل تاني']);
  const share = await run(newReport({ dataset: 'costs', columns: ['project', 'cost', 'expected', 'spentShare'], group: ['project'], sort: { field: 'cost', desc: true } })); assert.equal(read(share)[0]!.spentShare, Math.round((8_377_00 - 1_000_00) / 6_000_00 * 1e4) / 100, 'a group gets its own %, not a sum of percentages');
  const big = await run(newReport({ dataset: 'movements', columns: ['category', 'spent'], group: ['category'], filters: [{ field: 'spent', min: 900_00 }, { field: 'type', values: ['ADMIN_EXPENSE'] }] })); assert.deepEqual(read(big), [{ category: 'مرتبات', spent: 990_00 }], 'a limit looks at the number in the table');
  const amounts = await run(newReport({ dataset: 'movements', columns: ['date', 'amount'] })); assert.equal(total(amounts, 'amount'), null, 'receipts and transfers have no common total'); assert.ok(total(await run(newReport({ dataset: 'movements', columns: ['date', 'amount'], filters: [{ field: 'type', values: ['CLIENT_RECEIPT'] }] })), 'amount'));
  const vat = await run({ ...READY_REPORTS.vat, ...dates(null, '2026-12-31') }); assert.deepEqual(read(vat).map((r) => [r.received, r.net, r.vat]), [[11_400_00, 10_000_00, 1_400_00], [5_700_00, 5_000_00, 700_00]]);
  for (const def of Object.values(READY_REPORTS)) { assert.ok(reportSchema.safeParse(def).success); await run(def); }
  const same: SourceRow[] = [1, 2].map((id) => ({ party: { id, name: 'واحد' }, due: id })); assert.equal(buildReport(newReport({ dataset: 'contracts', columns: ['party', 'due'], group: ['party'] }), same).rows.length, 2, 'two people with one name stay two');
});
test('periods', () => {
  const p = (preset: ReportDefinition['period']['preset'], today = '2026-02-28') => { const r = resolvePeriod({ preset, from: null, to: null }, today); return [r.from, r.to]; };
  assert.deepEqual(p('thisMonth'), ['2026-02-01', '2026-02-28']); assert.deepEqual(p('lastMonth', '2026-01-15'), ['2025-12-01', '2025-12-31']); assert.deepEqual(p('thisQuarter', '2026-12-31'), ['2026-10-01', '2026-12-31']); assert.deepEqual(p('lastQuarter'), ['2025-10-01', '2025-12-31']); assert.deepEqual(p('lastYear'), ['2025-01-01', '2025-12-31']); assert.deepEqual(p('thisYear'), ['2026-01-01', '2026-12-31']);
});
test('only known columns, and only data the person may read', async () => {
  const fields = async (more: object) => { const r = await acc.post('/reports/run', { ...newReport({ dataset: 'movements', columns: ['date'] }), ...more }); assert.equal(r.status, 422, JSON.stringify(more)); return r.body.fields; };
  assert.equal((await fields({ columns: ['date', 'password_hash'] })).columns, 'invalid'); assert.equal((await fields({ columns: ['constructor'] })).columns, 'invalid'); assert.equal((await fields({ dataset: 'users' })).dataset, 'required'); assert.equal((await fields({ columns: [] })).columns, 'required'); assert.equal((await fields({ group: ['project'] })).columns, 'number_needed'); assert.equal((await fields({ group: ['description'], columns: ['cost'] })).group, 'invalid');
  assert.equal((await fields({ across: 'month' })).group, 'required'); assert.equal((await fields({ across: 'project', group: ['type'], columns: ['cost'] })).across, 'invalid'); assert.equal((await fields({ filters: [{ field: 'x' }] })).filters, 'invalid'); assert.equal((await fields(dates('2026-03-02', '2026-03-01'))).period, 'period_order'); assert.equal((await fields(dates(null, null))).period, 'required');
  const projects = newReport({ dataset: 'projects', columns: ['project', 'profit'] });
  assert.equal((await eng.get('/reports')).status, 403); assert.equal((await eng.post('/reports/run', projects)).status, 403); assert.equal((await reviewer.post('/reports/run', projects)).status, 403); assert.equal((await reviewer.get('/reports/options/projects')).status, 403); assert.equal((await reviewer.post('/reports/run', newReport({ dataset: 'contracts', columns: ['party', 'due'] }))).status, 200);
  assert.equal((await reviewer.post('/reports/run', newReport({ dataset: 'suppliers', columns: ['party', 'due'] }))).status, 403, 'every permission is needed, not just one'); assert.equal((await reviewer.post('/reports/saved', { name: 'x', definition: projects, roleIds: [] })).status, 403);
  assert.deepEqual(Object.keys((await reviewer.get('/reports/options/contracts')).body).sort(), ['contractors', 'projects', 'workItems']); assert.equal((await acc.get('/reports/options/nothing')).status, 404);
});
test('saved, shared, recent', async () => {
  const roles = (await acc.get('/reports/roles')).body, accountants = roles.find((r: any) => r.nameEn === 'Accountant').id; assert.deepEqual(roles.find((r: any) => r.id === limited).datasets, ['contracts']); assert.deepEqual(roles.find((r: any) => r.nameEn === 'Engineer').datasets, []);
  const body = (name: string, dataset: 'projects' | 'contracts', roleIds: number[]) => ({ name, note: null, roleIds, definition: newReport({ dataset, columns: ['project'] }) });
  const secret = (await ok(acc.post('/reports/saved', body('ربح المشاريع', 'projects', [accountants, limited])))).id, open = (await ok(acc.post('/reports/saved', body('العقود', 'contracts', [limited])))).id;
  assert.equal((await acc.post('/reports/saved', body('ربح المشاريع', 'projects', []))).body.fields.name, 'duplicate'); assert.equal((await acc.post('/reports/saved', { ...body('', 'projects', []), definition: { ...body('', 'projects', []).definition, columns: ['nope'] } })).body.fields.name, 'required');
  const names = async (b: Browser) => (await b.get('/reports')).body.saved.map((r: any) => r.name); assert.deepEqual(await names(acc), ['العقود', 'ربح المشاريع']); assert.deepEqual(await names(acc2), ['ربح المشاريع']); assert.deepEqual(await names(reviewer), ['العقود'], 'shared, but not without the right to the data'); assert.deepEqual(await names(owner), []);
  assert.equal((await reviewer.get('/reports/saved/' + secret)).status, 404); assert.equal((await owner.get('/reports/saved/' + secret)).status, 404); const seen = (await acc2.get('/reports/saved/' + secret)).body; assert.deepEqual([seen.mine, seen.roleIds, seen.definition.columns], [false, null, ['project']]);
  assert.equal((await acc2.put('/reports/saved/' + secret, { ...body('سرقة', 'projects', []), version: 1 })).status, 404); assert.equal((await acc2.del('/reports/saved/' + secret)).status, 404);
  for (const key of ['ready:profit', 'saved:' + secret, 'ready:profit']) await ok(acc2.post('/reports/recent', { key })); assert.equal((await reviewer.post('/reports/recent', { key: 'saved:' + secret })).status, 404); assert.equal((await acc2.post('/reports/recent', { key: 'ready:nope' })).status, 404); await ok(reviewer.post('/reports/recent', { key: 'ready:profit' }));
  assert.deepEqual((await acc2.get('/reports')).body.recent.map((r: any) => r.key), ['ready:profit', 'saved:' + secret]); assert.deepEqual((await reviewer.get('/reports')).body.recent, []);
  assert.equal((await acc.put('/reports/saved/' + secret, { ...body('الربح', 'projects', []), version: 7 })).body.code, 'stale'); await ok(acc.put('/reports/saved/' + secret, { ...body('الربح', 'projects', []), version: 1 })); assert.deepEqual(await names(acc2), []); assert.equal((await acc2.get('/reports')).body.recent.length, 1, 'no longer shared, so not in recent');
  await pool.query(`UPDATE reports SET definition = jsonb_set(definition, '{columns}', '["old_column"]') WHERE id = $1`, [open]); assert.equal((await acc.get('/reports/saved/' + open)).body.code, 'report_outdated');
  await ok(acc.del('/reports/saved/' + open)); assert.deepEqual(await names(acc), ['الربح']); assert.ok((await acc.get('/activity?pageSize=5')).body.items.some((e: any) => e.entity === 'reports' && e.action === 'delete'));
});
