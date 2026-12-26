import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { addQty, lineValue, linesAt, projectResult } from '@mostakhlas/shared';
import { Browser, addUser, pool, signIn } from './setup.ts';

await addUser('owner@x.test', 'ADMIN'); await addUser('acc@x.test', 'ACCOUNTANT');
const holderId = await addUser('holder@x.test', 'CUSTODY'), engId = await addUser('eng@x.test', 'ENGINEER'), eng2Id = await addUser('eng2@x.test', 'ENGINEER');
const [owner, acc, holder, eng, eng2] = await Promise.all(['owner', 'acc', 'holder', 'eng', 'eng2'].map((n) => signIn(n + '@x.test'))) as [Browser, Browser, Browser, Browser, Browser];

const made = async (b: Browser, path: string, body: object) => { const r = await b.post(path, body); assert.equal(r.status, 201, path + JSON.stringify(r.body)); return r.body.id as number; };
const ok = async (r: Promise<{ status: number; body: any }>) => { const x = await r; assert.ok(x.status < 300, x.status + JSON.stringify(x.body)); return x.body; };
const client = await made(owner, '/clients', { name: 'عميل' }), contractor = await made(owner, '/parties', { name: 'مقاول', type: 'CONTRACTOR' }), contractor2 = await made(owner, '/parties', { name: 'مقاول تاني', type: 'CONTRACTOR' }), supplier = await made(owner, '/parties', { name: 'مورد', type: 'SUPPLIER' });
const project = (name: string, more = {}) => ({ name, clientId: client, location: '', contractType: 'FIXED', supervisionFee: 0, supervisionRate: 0, vatEnabled: false, ...more });
const villa = await made(owner, '/projects', project('فيلا', { vatEnabled: true, supervisionFee: 100_000_00 })), shop = await made(owner, '/projects', project('محل', { contractType: 'PERCENTAGE', supervisionRate: 12.5 }));
await made(owner, '/cash-accounts', { name: 'عهدة', holderUserId: holderId });
const cash = (await owner.get('/cash-accounts/balances')).body.find((a: any) => a.type === 'MAIN_CASH').id as number;
const plaster = 3, electric = 4, day = '2026-03-10';
const add = (b: Browser, type: string, amount: number, more = {}) => b.post('/transactions', { type, amount, date: day, requestKey: randomUUID(), ...more });
const spend = (projectId: number, amount: number, more = {}) => add(acc, 'PROJECT_EXPENSE', amount, { projectId, workItemId: plaster, costType: 'MATERIALS', fromId: cash, ...more });
const card = async (id: number, b = acc) => (await b.get(`/projects/${id}/card`)).body;
const line = (description: string, qty: number, rate: number, id?: number) => ({ id, description, unit: 'م', qty, rate });
const contract = (projectId: number, partyId: number, workItemId: number, lines = [line('محارة', 100, 80_00)]) => made(acc, '/contracts', { projectId, partyId, workItemId, lines });

test('the sums are exact', () => {
  assert.equal(lineValue(0.1, 3), 0); assert.equal(lineValue(33.333, 1_00), 33_33); assert.equal(lineValue(12.345, 99_99, 87.5), 1_080_08); // 12.345 x 99.99 x 0.875 = 1080.0795
  assert.equal(lineValue(1.005, 100_00), 100_50); assert.equal(lineValue(9_999_999.999, 99_999_99, 100), 99_999_989_990_000); assert.equal(addQty(0.1, 0.2), 0.3);
  const base = { supervisionFee: 10, supervisionRate: 0, progress: 50, paid: 0, cost: 5 };
  assert.deepEqual(projectResult({ ...base, contractType: 'FIXED', boq: null }), { value: null, revenue: null, profit: null, remaining: null, clientBalance: null }, 'nothing is invented before there is a BOQ');
  assert.deepEqual(projectResult({ ...base, contractType: 'FIXED', boq: 91, paid: 60 }), { value: 101, revenue: 51, profit: 46, remaining: 41, clientBalance: 9 });
});
test('a fixed project with VAT: every number by hand, and cost equals the journal', async () => {
  for (const v of [{ kind: 'ORIGINAL', date: '2025-11-01', amount: 900_000_00 }, { kind: 'ADDENDUM', date: '2026-02-01', amount: 120_000_00 }, { kind: 'AMENDMENT', date: '2026-03-01', amount: -20_000_00, note: 'إلغاء رخام' }]) await ok(acc.post(`/projects/${villa}/boq`, v));
  await ok(acc.post(`/projects/${villa}/budget`, { workItemId: plaster, materials: 40_000_00, labour: 30_000_00 }));
  await ok(acc.post(`/projects/${villa}/progress`, { date: '2026-02-15', percent: 10 })); await ok(acc.post(`/projects/${villa}/progress`, { date: '2026-03-15', percent: 27.5 }));
  await contract(villa, contractor, plaster);
  await ok(add(acc, 'CLIENT_RECEIPT', 342_000_00, { projectId: villa })); // 300,000 without VAT
  await ok(spend(villa, 25_000_00)); await ok(add(acc, 'SUPPLIER_INVOICE', 8_000_00, { projectId: villa, workItemId: plaster, partyId: supplier })); await ok(add(acc, 'SUPPLIER_PAYMENT', 3_000_00, { projectId: villa, partyId: supplier, fromId: cash }));
  await ok(add(acc, 'CONTRACTOR_PAYMENT', 5_000_00, { projectId: villa, workItemId: plaster, partyId: contractor, fromId: cash }));
  const wrong = (await ok(spend(villa, 9_000_00))).id; await ok(acc.post(`/transactions/${wrong}/cancel`));
  const edited = (await ok(spend(villa, 1_000_00, { workItemId: electric, costType: 'LABOUR' }))).id;
  await ok(acc.put('/transactions/' + edited, { type: 'PROJECT_EXPENSE', amount: 2_000_00, date: day, projectId: villa, workItemId: electric, costType: 'LABOUR', fromId: cash, version: 1 }));
  const c = await card(villa), f = c.office.figures;
  assert.deepEqual({ value: f.value, paid: f.paid, remaining: f.remaining, cost: f.cost, revenue: f.revenue, profit: f.profit, clientBalance: f.clientBalance, progress: f.progress, expected: f.expected },
    { value: 1_100_000_00, paid: 300_000_00, remaining: 800_000_00, cost: 40_000_00, revenue: 302_500_00, profit: 262_500_00, clientBalance: -2_500_00, progress: 27.5, expected: 70_000_00 });
  assert.deepEqual(c.items.map((i: any) => [i.workItemId, i.expectedMaterials, i.materials, i.expectedLabour, i.labour]), [[electric, 0, 0, 0, 2_000_00], [plaster, 40_000_00, 33_000_00, 30_000_00, 5_000_00]]);
  assert.deepEqual(c.office.suppliers.map((s: any) => [s.partyId, s.invoiced, s.paid, s.due]), [[supplier, 8_000_00, 3_000_00, 5_000_00]]);
  const journal = (await pool.query("SELECT sum(debit - credit) * 100 v FROM journal_lines l JOIN accounts a ON a.id = l.account_id WHERE a.code IN ('5100', '5200') AND project_id = $1", [villa])).rows[0].v; assert.equal(Number(journal), f.cost);
});
test('a percentage project: revenue is cost plus supervision, on every expense', async () => {
  await ok(add(acc, 'CLIENT_RECEIPT', 10_000_00, { projectId: shop })); await ok(spend(shop, 8_000_01));
  const f = (await card(shop)).office.figures; assert.deepEqual([f.value, f.remaining, f.cost, f.revenue, f.profit, f.clientBalance], [null, null, 8_000_01, 9_000_01, 1_000_00, 999_99]);
  await owner.put('/openings', { kind: 'CLIENT', targetId: shop, amount: -500_00, was: 0 });
  const g = (await card(shop)).office.figures; assert.deepEqual([g.opening, g.paid, g.clientBalance], [-500_00, 10_000_00, 999_99], 'an opening balance is shown, never mixed into payments');
  assert.equal((await acc.post(`/projects/${shop}/boq`, { kind: 'ORIGINAL', date: day, amount: 1 })).body.fields.kind, 'invalid', 'no BOQ on a percentage project');
});
test('contract value: one original, additions after it, never below zero', async () => {
  const p = await made(acc, '/projects', project('مقايسة')), boq = (v: object) => acc.post(`/projects/${p}/boq`, { date: day, ...v });
  assert.equal((await boq({ kind: 'ADDENDUM', amount: 5 })).body.fields.kind, 'boq_first'); assert.equal((await boq({ kind: 'ORIGINAL', amount: -5 })).body.fields.amount, 'amount_invalid');
  const both = await Promise.all([boq({ kind: 'ORIGINAL', amount: 100 }), boq({ kind: 'ORIGINAL', amount: 200 })]); assert.deepEqual(both.map((r) => r.status).sort(), [204, 422]);
  assert.equal((await boq({ kind: 'AMENDMENT', amount: -300 })).body.fields.amount, 'boq_negative'); await ok(boq({ kind: 'AMENDMENT', amount: -50 }));
  const [original, change] = (await card(p)).office.boq; assert.equal((await acc.del(`/projects/${p}/boq/${original.id}`)).body.code, 'boq_first');
  assert.equal((await acc.put(`/projects/${p}/boq/${change.id}`, { kind: 'AMENDMENT', date: day, amount: 7, version: 9 })).body.code, 'stale'); await ok(acc.put(`/projects/${p}/boq/${change.id}`, { kind: 'AMENDMENT', date: day, amount: 7, version: 1 }));
  assert.equal((await acc.put('/projects/' + p, { ...project('مقايسة', { contractType: 'PERCENTAGE' }), version: 1 })).body.fields.contractType, 'locked');
  assert.equal((await acc.put(`/projects/${villa}/boq/${change.id}`, { kind: 'AMENDMENT', date: day, amount: 7, version: 2 })).status, 404, 'a part belongs to its own project');
  assert.equal((await acc.del('/projects/' + p)).body.result, 'deleted', 'a project with only its set-up can still be deleted');
});
test('expected cost keeps every change with its reason', async () => {
  const p = await made(acc, '/projects', project('ميزانية')), url = `/projects/${p}/budget`;
  assert.equal((await acc.post(url, { workItemId: plaster, materials: 0, labour: 0 })).body.fields.materials, 'required'); await ok(acc.post(url, { workItemId: plaster, materials: 100, labour: 50 })); assert.equal((await acc.post(url, { workItemId: plaster, materials: 1, labour: 1 })).body.fields.workItemId, 'duplicate');
  const b = (await card(p)).items[0]; assert.equal((await acc.put(`${url}/${b.budgetId}`, { workItemId: electric, materials: 1, labour: 1, version: 1 })).body.fields.workItemId, 'locked');
  await ok(acc.put(`${url}/${b.budgetId}`, { workItemId: plaster, materials: 300, labour: 50, reason: 'زيادة أسعار', version: 1 })); await ok(acc.del(`${url}/${b.budgetId}`));
  assert.deepEqual((await acc.get(`/projects/${p}/budget-history`)).body.map((h: any) => [h.before, h.after, h.reason]), [[{ materials: 300, labour: 50 }, null, null], [{ materials: 100, labour: 50 }, { materials: 300, labour: 50 }, 'زيادة أسعار'], [null, { materials: 100, labour: 50 }, null]]);
});
test('an engineer: assigned projects only, no money from the client, own entries only', async () => {
  assert.equal((await eng.get(`/projects/${villa}/card`)).status, 404); assert.deepEqual((await eng.get('/projects/mine')).body, []);
  assert.equal((await acc.put(`/projects/${villa}/engineers`, { userIds: [holderId] })).body.fields.userIds, 'invalid'); await ok(acc.put(`/projects/${villa}/engineers`, { userIds: [engId, eng2Id] }));
  const c = await card(villa, eng); assert.deepEqual(Object.keys(c).sort(), ['can', 'clientName', 'closed', 'code', 'cost', 'expected', 'id', 'items', 'location', 'name', 'office', 'progress', 'progressEntries']); assert.equal(c.office, null); assert.deepEqual(c.can, { edit: false, progress: true });
  assert.deepEqual(Object.keys((await eng.get('/projects/mine')).body[0]).sort(), ['clientName', 'closed', 'code', 'cost', 'expected', 'id', 'location', 'name', 'progress']);
  for (const text of [JSON.stringify(c), JSON.stringify((await eng.get('/projects/mine')).body)]) assert.doesNotMatch(text, /supervision|revenue|profit|paid|remaining|value|balance|opening/i);
  for (const p of ['/projects', `/projects/${villa}/budget-history`, '/projects/options', '/contracts', '/alerts', `/clients/${client}/card`, `/parties/${contractor}/card`, '/transactions']) assert.equal((await eng.get(p)).status, 403, p);
  for (const [m, p] of [['POST', 'boq'], ['POST', 'budget'], ['PUT', 'engineers']] as const) assert.equal((await eng.send(m, `/projects/${villa}/${p}`, {})).status, 403);
  await ok(eng.post(`/projects/${villa}/progress`, { date: '2026-04-01', percent: 30 })); assert.equal((await eng.post(`/projects/${villa}/progress`, { date: '2026-04-01', percent: 31 })).body.fields.date, 'date_used');
  assert.equal((await eng.post(`/projects/${villa}/progress`, { date: '2098-01-01', percent: 31 })).body.fields.date, 'date_future'); assert.equal((await eng.post(`/projects/${villa}/progress`, { date: '2026-04-02', percent: 101 })).body.fields.percent, 'invalid');
  assert.equal((await eng.post(`/projects/${shop}/progress`, { date: '2026-04-01', percent: 30 })).status, 404, 'not assigned');
  const mine = (await card(villa, eng2)).progressEntries.find((e: any) => e.percent === 30); assert.equal(mine.canEdit, false);
  assert.equal((await eng2.put(`/projects/${villa}/progress/${mine.id}`, { date: '2026-04-01', percent: 99, version: 1 })).status, 403); assert.equal((await eng2.del(`/projects/${villa}/progress/${mine.id}`)).status, 403);
  await ok(eng.put(`/projects/${villa}/progress/${mine.id}`, { date: '2026-04-01', percent: 32, version: 1 })); assert.equal((await card(villa)).progress, 32); await ok(eng.del(`/projects/${villa}/progress/${mine.id}`)); assert.equal((await card(villa)).progress, 27.5);
  await ok(acc.put(`/projects/${villa}/engineers`, { userIds: [engId] })); assert.equal((await eng2.get(`/projects/${villa}/card`)).status, 404, 'removed at once');
});
test('contracts and statements: previous, current, total, payout and what is due', async () => {
  const id = await contract(shop, contractor, plaster, [line('محارة حوائط', 100, 80_00), line('محارة أسقف', 50, 95_50)]), get = async () => (await acc.get('/contracts/' + id)).body, [walls, roof] = (await get()).lines;
  const save = (date: string, rows: [number, number, number][], sid?: number, version?: number) => { const body = { date, version, lines: rows.map(([lineId, qty, payout]) => ({ lineId, qty, payout })) }; return sid ? acc.put(`/contracts/${id}/statements/${sid}`, body) : acc.post(`/contracts/${id}/statements`, body); };
  assert.equal((await get()).agreed, 8_000_00 + 4_775_00);
  assert.equal((await save('2026-03-01', [[walls.id, 0, 80]])).body.fields.lines, 'statement_empty');
  assert.deepEqual((await save('2026-03-01', [[walls.id, -1, 180]])).body.fields, { lines: 'invalid', 'lines.0.qty': 'invalid', 'lines.0.payout': 'invalid' });
  await ok(save('2026-03-01', [[walls.id, 40.5, 80], [roof.id, 0, 80]])); await ok(save('2026-04-01', [[walls.id, 30, 90], [roof.id, 10, 50]]));
  await ok(add(acc, 'CONTRACTOR_PAYMENT', 2_000_00, { projectId: shop, workItemId: plaster, partyId: contractor, fromId: cash, date: '2026-03-05' }));
  let k = await get(); const [second, first] = k.statements;
  assert.deepEqual([first.value, first.paid, first.due], [2_592_00, 0, 2_592_00], 'as it stood that day'); // 40.5 x 80 x 80%
  assert.deepEqual(second.rows.map((r: any) => [r.previous, r.qty, r.total, r.payout, r.value]), [[40.5, 30, 70.5, 90, 5_076_00], [0, 10, 10, 50, 477_50]]); assert.deepEqual([k.value, k.paid, k.due, second.paid], [5_553_50, 2_000_00, 3_553_50, 2_000_00]);
  await ok(save('2026-03-01', [[walls.id, 20, 70]], first.id, 1)); k = await get(); assert.equal(k.value, 50 * 80_00 * 0.9 + 477_50, 'an older statement changes the total, not the latest payout'); assert.equal((await save('2026-04-01', [[walls.id, 1, 1]], first.id, 2)).body.fields.date, 'date_used');
  assert.equal((await save('2026-03-01', [[walls.id, 1, 1]], first.id, 1)).body.code, 'stale'); await ok(save('2026-05-01', [[walls.id, 0, 100], [roof.id, 0, 50]])); assert.equal((await get()).value, 4_000_00 + 477_50, 'releasing the held part alone is a statement');
  const body = (lines: object[], more = {}) => ({ projectId: shop, partyId: contractor, workItemId: plaster, version: k.version, lines, ...more });
  assert.equal((await acc.put('/contracts/' + id, body([line('محارة حوائط', 100, 80_00, walls.id)]))).body.fields.lines, 'line_used'); assert.equal((await acc.put('/contracts/' + id, body([walls, roof], { workItemId: electric }))).body.fields.workItemId, 'locked');
  assert.equal((await acc.post('/contracts', body([line('x', 1, 1)]))).body.fields.partyId, 'duplicate'); assert.deepEqual((await acc.post('/contracts', body([{ description: '', qty: 0, rate: 0 }]))).body.fields, { lines: 'required', 'lines.0.description': 'required', 'lines.0.qty': 'invalid', 'lines.0.rate': 'amount_invalid' });
  assert.equal((await acc.del('/contracts/' + id)).body.code, 'contract_paid');
  const journal = async () => (await pool.query('SELECT count(*)::int n FROM journal_entries')).rows[0].n, n = await journal(); await ok(acc.del(`/contracts/${id}/statements/${second.id}`)); assert.equal(await journal(), n, 'statements never touch the accounts');
  const list = (await acc.get('/contracts?q=' + encodeURIComponent('مقاول محل'))).body; assert.deepEqual([list.total, (await acc.get(`/contracts?projectId=${shop}`)).body.total], [1, 1]);
});
test('paying a contractor needs a contract, also from custody; amounts due stay in the office', async () => {
  const pay = { projectId: shop, workItemId: electric, partyId: contractor2 };
  assert.equal((await add(acc, 'CONTRACTOR_PAYMENT', 100, { ...pay, fromId: cash })).body.fields.partyId, 'no_contract'); assert.equal((await add(holder, 'CONTRACTOR_PAYMENT', 100, pay)).body.fields.partyId, 'no_contract');
  const id = await contract(shop, contractor2, electric); const draft = await ok(add(holder, 'CONTRACTOR_PAYMENT', 100, pay));
  assert.equal((await acc.del('/contracts/' + id)).body.code, 'contract_paid', 'a waiting draft counts'); await ok(acc.post(`/transactions/${draft.id}/reject`));
  const seen = (await holder.get('/transactions/options')).body.contracts; assert.ok(seen.length && seen.every((c: any) => c.due === null && !('rate' in c) && !('value' in c))); assert.ok((await acc.get('/transactions/options')).body.contracts.every((c: any) => typeof c.due === 'number'));
  const p = (await acc.post('/transactions/preview', { type: 'CONTRACTOR_PAYMENT', amount: 100, date: day, ...pay, fromId: cash })).body; assert.deepEqual(p.warnings.map((w: any) => [w.code, w.amount]), [['negative', undefined], ['overpaid', 100]]);
  assert.deepEqual((await holder.post('/transactions/preview', { type: 'CONTRACTOR_PAYMENT', amount: 100, date: day, ...pay })).body.warnings.map((w: any) => w.code), ['negative'], 'a holder learns nothing about the contract');
  for (let i = 0; i < 4; i++) {
    const k = i ? await contract(shop, contractor2, electric) : id, r = await Promise.all([acc.del('/contracts/' + k), add(acc, 'CONTRACTOR_PAYMENT', 100 + i, { ...pay, fromId: cash })]);
    assert.ok((r[0].status === 204 && r[1].status === 422) || (r[0].status === 409 && r[1].status === 201), 'never a payment without its contract: ' + r.map((x) => x.status)); if (r[0].status === 409) break;
  }
});
test('closed projects refuse every kind of change', async () => {
  const p = await made(acc, '/projects', project('مقفول')); await ok(acc.post(`/projects/${p}/boq`, { kind: 'ORIGINAL', date: day, amount: 100 })); await ok(acc.post(`/projects/${p}/progress`, { date: day, percent: 5 })); const k = await contract(p, contractor, plaster), l = (await acc.get('/contracts/' + k)).body.lines[0];
  const boq = (await card(p)).office.boq[0].id; assert.equal((await acc.del('/projects/' + p)).body.result, 'archived');
  const tries = [acc.post(`/projects/${p}/boq`, { kind: 'ADDENDUM', date: day, amount: 1 }), acc.del(`/projects/${p}/boq/${boq}`), acc.post(`/projects/${p}/budget`, { workItemId: plaster, materials: 1, labour: 1 }), acc.post(`/projects/${p}/progress`, { date: '2026-05-05', percent: 5 }), acc.put(`/projects/${p}/engineers`, { userIds: [] }), acc.post(`/contracts/${k}/statements`, { date: day, lines: [{ lineId: l.id, qty: 1, payout: 100 }] }), acc.del('/contracts/' + k)];
  assert.deepEqual((await Promise.all(tries)).map((r) => r.body.code), tries.map(() => 'project_closed')); assert.equal((await acc.post('/contracts', { projectId: p, partyId: contractor2, workItemId: plaster, lines: [line('x', 1, 1)] })).body.fields.projectId, 'project_closed');
  assert.deepEqual((await card(p)).can, { edit: false, progress: false });
});
test('client, contractor and supplier cards; an opening debt has no project', async () => {
  await owner.put('/openings', { kind: 'SUPPLIER', targetId: supplier, amount: 700_00, was: 0 });
  assert.deepEqual((await acc.get(`/clients/${client}/card`)).body.projects.filter((p: any) => [villa, shop].includes(p.id)).map((p: any) => p.paid).sort(), [10_000_00, 300_000_00]);
  assert.deepEqual((await acc.get(`/parties/${contractor}/card`)).body.contracts.map((c: any) => c.projectName).sort(), ['فيلا', 'محل', 'مقفول']);
  assert.deepEqual((await acc.get(`/parties/${supplier}/card`)).body.suppliers.map((s: any) => [s.projectId, s.due]), [[null, 700_00], [villa, 5_000_00]]); assert.equal((await acc.put('/parties/' + contractor, { name: 'مقاول', type: 'SUPPLIER', version: 1 })).body.fields.type, 'locked');
});
test('alerts: found, dismissed with a reason, back when they get worse', async () => {
  const p = await made(acc, '/projects', project('تنبيهات')); await ok(acc.post(`/projects/${p}/budget`, { workItemId: electric, materials: 1000_00, labour: 0 }));
  const kinds = async () => (await acc.get('/alerts')).body.items.filter((a: any) => (a.link.to === 'project' && a.link.id === p) || a.name === 'تنبيهات').map((a: any) => a.kind).sort(), wire = (amount: number, date = day) => ok(spend(p, amount, { workItemId: electric, date }));
  await wire(600_00); assert.deepEqual(await kinds(), ['spending_ahead']); await wire(350_00); assert.deepEqual(await kinds(), ['budget_near', 'spending_ahead']);
  assert.equal((await acc.post('/alerts/dismiss', { key: `budget_near:${p}:${electric}`, reason: ' ' })).body.fields.reason, 'required'); await ok(acc.post('/alerts/dismiss', { key: `budget_near:${p}:${electric}`, reason: 'عارفين' })); await ok(acc.post('/alerts/dismiss', { key: 'spending_ahead:' + p, reason: 'عارفين' })); assert.deepEqual(await kinds(), []);
  await wire(200_00); assert.deepEqual(await kinds(), ['budget_over', 'spending_ahead'], 'over the budget is a new alert, and the gap grew'); await wire(200_00, '2026-03-12'); assert.deepEqual(await kinds(), ['budget_over', 'duplicate', 'spending_ahead']);
  const { limits } = (await acc.get('/alerts')).body; assert.equal((await acc.put('/alerts/limits', { ...limits, duplicateDays: 1.5 })).body.fields.duplicateDays, 'invalid'); await ok(acc.put('/alerts/limits', { ...limits, duplicateDays: 1 })); assert.ok(!(await kinds()).includes('duplicate')); assert.equal((await acc.put('/alerts/limits', limits)).body.code, 'stale');
  const all = (await acc.get('/alerts')).body.items.map((a: any) => a.kind); for (const kind of ['negative', 'overpaid', 'edited', 'client_exhausted']) assert.ok(all.includes(kind), kind);
  assert.equal((await acc.post('/alerts/dismiss', { key: 'nope:1', reason: 'x' })).status, 404);
});
test('linesAt ignores what came after the date', () => {
  const lines = [{ id: 1, description: 'x', unit: null, qty: 10, rate: 100 }], s = (id: number, date: string, qty: number, payout: number) => ({ id, date, version: 1, lines: [{ lineId: 1, qty, payout }] });
  assert.deepEqual(linesAt(lines, [s(2, '2026-02-01', 3, 100), s(1, '2026-01-01', 2, 50)], '2026-01-01'), [{ lineId: 1, previous: 0, qty: 2, total: 2, payout: 50, value: 100 }]);
});
