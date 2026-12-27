import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { netOfVat } from '@mostakhlas/shared';
import { journalLines } from '../src/features/transactions/posting.ts';
import { Browser, addUser, base, pool, signIn } from './setup.ts';

await addUser('owner@x.test', 'ADMIN'); await addUser('acc@x.test', 'ACCOUNTANT');
const holderId = await addUser('holder@x.test', 'CUSTODY'), secondId = await addUser('second@x.test', 'CUSTODY'); await addUser('eng@x.test', 'ENGINEER');
const [owner, acc, holder, second, engineer] = await Promise.all(['owner@x.test', 'acc@x.test', 'holder@x.test', 'second@x.test', 'eng@x.test'].map((e) => signIn(e))) as [Browser, Browser, Browser, Browser, Browser];

const made = async (b: Browser, path: string, body: object) => { const r = await b.post(path, body); assert.equal(r.status, 201, JSON.stringify(r.body)); return r.body.id as number; };
const client = await made(owner, '/clients', { name: 'عميل' }), contractor = await made(owner, '/parties', { name: 'مقاول', type: 'CONTRACTOR' }), supplier = await made(owner, '/parties', { name: 'مورد', type: 'SUPPLIER' });
const project = (name: string, more = {}) => ({ name, clientId: client, location: '', contractType: 'FIXED', supervisionFee: 5_000_00, supervisionRate: 0, vatEnabled: false, ...more });
const villa = await made(owner, '/projects', project('فيلا')), office = await made(owner, '/projects', project('مكتب', { vatEnabled: true }));
const custody = await made(owner, '/cash-accounts', { name: 'عهدة أولى', holderUserId: holderId }), custody2 = await made(owner, '/cash-accounts', { name: 'عهدة تانية', holderUserId: secondId });
const { bank, cash } = Object.fromEntries((await owner.get('/cash-accounts/balances')).body.map((a: any) => [{ BANK: 'bank', MAIN_CASH: 'cash' }[a.type as string] ?? a.id, a.id])) as { bank: number; cash: number };
const item = 1, category = 1;
const contract = (partyId: number) => made(owner, '/contracts', { projectId: villa, partyId, workItemId: item, lines: [{ description: 'أعمال', unit: 'م', qty: 10, rate: 100_00 }] });
await contract(contractor);

const day = '2026-03-10';
const tx = (type: string, amount: number, more = {}) => ({ type, amount, date: day, requestKey: randomUUID(), ...more });
const add = (b: Browser, type: string, amount: number, more = {}) => b.post('/transactions', tx(type, amount, more));
const expense = { projectId: villa, workItemId: item, costType: 'MATERIALS' };
const balance = async (id: number) => (await owner.get('/cash-accounts/balances')).body.find((a: any) => a.id === id);
/** Balance of a ledger account from the journal, debit positive. */
const ledger = async (code: string) => (await pool.query('SELECT coalesce(sum(debit - credit) * 100, 0)::float8 v FROM journal_lines l JOIN accounts a ON a.id = l.account_id WHERE a.code = $1', [code])).rows[0].v as number;
const moves = async (run: () => Promise<unknown>, codes: string[]) => { const before = await Promise.all(codes.map(ledger)); await run(); const after = await Promise.all(codes.map(ledger)); return after.map((v, i) => Math.round(v - before[i]!)); };
const soundBooks = async () => {
  const bad = await pool.query('SELECT entry_id FROM journal_lines GROUP BY entry_id HAVING sum(debit) <> sum(credit)'); assert.equal(bad.rowCount, 0);
  const missing = await pool.query(`SELECT t.id FROM transactions t LEFT JOIN journal_entries e ON e.transaction_id = t.id GROUP BY t.id HAVING count(e.id) <> CASE t.status WHEN 'POSTED' THEN 1 WHEN 'CANCELLED' THEN 2 ELSE 0 END`); assert.equal(missing.rowCount, 0, 'each posted entry is in the journal once');
};

test('every type posts to the right accounts', async () => {
  const check = async (type: string, more: object, expected: Record<string, number>, amount = 1000_00) => assert.deepEqual(await moves(async () => { const r = await add(acc, type, amount, more); assert.equal(r.status, 201, type + JSON.stringify(r.body)); }, Object.keys(expected)), Object.values(expected), type);
  await check('CLIENT_RECEIPT', { projectId: villa }, { 1100: 50_000_00, 1200: -50_000_00, 2200: 0 }, 50_000_00);
  await check('CLIENT_RECEIPT', { projectId: office }, { 1100: 114_00, 1200: -100_00, 2200: -14_00 }, 114_00);
  await check('BANK_TO_CASH', {}, { 1100: -20_000_00, 1110: 20_000_00 }, 20_000_00);
  await check('CUSTODY_ISSUE', { custodyId: custody }, { 1110: -5000_00, '1120001': 5000_00 }, 5000_00);
  await check('CUSTODY_RETURN', { custodyId: custody }, { 1110: 1000_00, '1120001': -1000_00 });
  await check('PROJECT_EXPENSE', { ...expense, fromId: cash }, { 5100: 1000_00, 1110: -1000_00 });
  await check('PROJECT_EXPENSE', { ...expense, costType: 'LABOUR', fromId: bank }, { 5200: 1000_00, 1100: -1000_00 });
  await check('CONTRACTOR_PAYMENT', { projectId: villa, workItemId: item, partyId: contractor, fromId: cash }, { 5200: 1000_00, 1110: -1000_00 });
  await check('SUPPLIER_INVOICE', { projectId: villa, workItemId: item, partyId: supplier }, { 5100: 1000_00, 2100: -1000_00, 1110: 0 });
  await check('SUPPLIER_PAYMENT', { projectId: villa, partyId: supplier, fromId: cash }, { 2100: 400_00, 1110: -400_00 }, 400_00);
  await check('ADMIN_EXPENSE', { categoryId: category, fromId: cash }, { '6000001': 1000_00, 1110: -1000_00 });
  await check('BANK_FEE', {}, { 6900: 25_50, 1100: -25_50 }, 25_50);
  assert.deepEqual((await acc.get('/transactions/options')).body.supplierDues, [{ partyId: supplier, projectId: villa, amount: 600_00 }]);
  await soundBooks();
});
test('VAT is split to the piaster and always adds up', () => {
  for (const amount of [1, 3, 99, 114_00, 100_01, 777_77, 99_999_999_99]) {
    const lines = journalLines({ type: 'CLIENT_RECEIPT', amount, fromCode: null, toCode: '1100', categoryCode: null, costType: null, vatEnabled: true });
    assert.equal(lines.reduce((s, l) => s + l.debit - l.credit, 0), 0); assert.ok(lines.every((l) => l.debit + l.credit > 0));
  }
  assert.equal(netOfVat(114_00), 100_00);
});
test('each type asks for its own fields, and says all of them at once', async () => {
  const wrong = async (type: string, more = {}) => Object.keys((await acc.post('/transactions', { type, requestKey: randomUUID(), ...more })).body.fields).sort();
  assert.deepEqual(await wrong('PROJECT_EXPENSE'), ['amount', 'costType', 'date', 'fromId', 'projectId', 'workItemId']);
  assert.deepEqual(await wrong('ADMIN_EXPENSE', { amount: 0, date: '2025-12-31' }), ['amount', 'categoryId', 'date', 'fromId']);
  assert.deepEqual(await wrong('SUPPLIER_INVOICE', { amount: 1.5, date: '2026-02-30' }), ['amount', 'date', 'partyId', 'projectId', 'workItemId']);
  assert.equal((await add(acc, 'CONTRACTOR_PAYMENT', 100, { projectId: villa, workItemId: item, partyId: supplier, fromId: cash })).body.fields.partyId, 'invalid');
  assert.equal((await add(acc, 'CUSTODY_ISSUE', 100, { custodyId: cash })).body.fields.custodyId, 'invalid');
  assert.equal((await add(acc, 'NOPE', 100)).status, 422);
  const r = await add(acc, 'BANK_FEE', 100, { projectId: villa, partyId: supplier }); const saved = (await acc.get('/transactions/' + r.body.id)).body;
  assert.deepEqual([saved.projectId, saved.partyId, saved.fromId], [null, null, bank], 'left-over choices are dropped');
});
test('the same form sent twice is saved once', async () => {
  const body = tx('BANK_FEE', 77_00), [a, b] = await Promise.all([acc.post('/transactions', body), acc.post('/transactions', body)]), c = await acc.post('/transactions', body);
  assert.equal(new Set([a, b, c].map((r) => r.body.id)).size, 1); await soundBooks();
  const changed = await acc.post('/transactions', { ...body, amount: 78_00 }); assert.deepEqual([changed.status, changed.body.code], [409, 'already_saved'], 'a changed amount is never reported as saved');
  for (const [type, more] of [['CUSTODY_ISSUE', { custodyId: custody }], ['CUSTODY_RETURN', { custodyId: custody }], ['CONTRACTOR_PAYMENT', { projectId: villa, workItemId: item, partyId: contractor, fromId: cash }], ['SUPPLIER_INVOICE', { projectId: villa, workItemId: item, partyId: supplier }], ['PROJECT_EXPENSE', { ...expense, fromId: cash, description: ' رمل ', documentNo: 'K-1' }]] as const) {
    const form = tx(type, 1_00, more), first = await acc.post('/transactions', form), again = await acc.post('/transactions', form); assert.deepEqual([first.status, again.status, again.body.id], [201, 201, first.body.id], type);
    await acc.post(`/transactions/${first.body.id}/cancel`);
  }
});
test('cancelled twice at the same moment, or dated in the future: one reversal, never before the original', async () => {
  const { id } = (await add(acc, 'BANK_FEE', 5_00, { date: '2090-01-01' })).body, r = await Promise.all([acc, owner].map((b) => b.post(`/transactions/${id}/cancel`)));
  assert.deepEqual(r.map((x) => x.status).sort(), [204, 409]); assert.equal((await acc.get('/transactions/' + id)).body.cancelledOn, '2090-01-01'); await soundBooks();
});
test('a draft whose supplier or item was archived meanwhile is still approved whole', async () => {
  const party = await made(owner, '/parties', { name: 'مقاول مؤقت', type: 'CONTRACTOR' }); await contract(party); const { id } = (await add(holder, 'CONTRACTOR_PAYMENT', 3_00, { projectId: villa, workItemId: item, partyId: party })).body;
  assert.equal((await owner.del('/parties/' + party)).body.result, 'archived'); assert.equal((await acc.post('/transactions/approve', { items: [{ id, version: 1 }] })).status, 204); await soundBooks();
});
test('a document number is used once, until it is cancelled', async () => {
  const more = { categoryId: category, fromId: cash, documentNo: 'F-١٠' }, first = await add(acc, 'ADMIN_EXPENSE', 100, more);
  assert.equal((await add(acc, 'ADMIN_EXPENSE', 200, { ...more, documentNo: 'f-10' })).body.fields.documentNo, 'duplicate');
  await acc.post(`/transactions/${first.body.id}/cancel`); assert.equal((await add(acc, 'ADMIN_EXPENSE', 200, more)).status, 201);
});
test('editing: wording in place, anything else reversed on its own date and replaced', async () => {
  const more = { ...expense, fromId: cash, description: 'رمل', documentNo: 'E1' }, { id } = (await add(acc, 'PROJECT_EXPENSE', 300_00, more)).body, before = (await balance(cash)).balance;
  const same = await acc.put('/transactions/' + id, { ...tx('PROJECT_EXPENSE', 300_00, more), description: 'رمل وزلط', version: 1 }); assert.equal(same.body.id, id);
  assert.equal((await acc.put('/transactions/' + id, { ...tx('PROJECT_EXPENSE', 350_00, more), version: 1 })).body.code, 'stale');
  const moved = await acc.put('/transactions/' + id, { ...tx('PROJECT_EXPENSE', 350_00, more), date: '2026-03-12', version: 2 }); assert.notEqual(moved.body.id, id);
  assert.equal((await balance(cash)).balance, before - 50_00);
  const old = (await acc.get('/transactions/' + id)).body, now = (await acc.get('/transactions/' + moved.body.id)).body;
  assert.deepEqual([old.status, old.cancelledOn, old.replacedById, now.replacesId], ['CANCELLED', day, now.id, id]);
  assert.deepEqual(now.history.map((h: any) => h.action), ['update', 'update', 'create']); assert.deepEqual(now.history[0].changes.amount, [300_00, 350_00]);
  assert.ok(!(await acc.get('/transactions?pageSize=200')).body.items.some((t: any) => t.id === id), 'the list shows only the replacement');
  assert.equal((await acc.put('/transactions/' + id, { ...tx('PROJECT_EXPENSE', 1, more), version: 3 })).status, 409);
  await soundBooks();
});
test('two people edit or cancel at the same moment: one wins', async () => {
  const more = { categoryId: category, fromId: cash }, { id } = (await add(acc, 'ADMIN_EXPENSE', 100_00, more)).body, before = (await balance(cash)).balance;
  const r = await Promise.all([acc.put('/transactions/' + id, { ...tx('ADMIN_EXPENSE', 150_00, more), version: 1 }), owner.put('/transactions/' + id, { ...tx('ADMIN_EXPENSE', 170_00, more), version: 1 }), owner.post(`/transactions/${id}/cancel`)]);
  assert.equal(r.filter((x) => x.status < 300).length, 1); assert.equal(r.filter((x) => x.status === 409).length, 2);
  assert.ok([before, before - 50_00, before - 70_00, before + 100_00].includes((await balance(cash)).balance)); await soundBooks();
});
test('custody: drafts wait, only approval moves the balance', async () => {
  const start = (await balance(custody)).balance, more = { ...expense, description: 'أسمنت' };
  const { id } = (await add(holder, 'PROJECT_EXPENSE', 200_00, { ...more, fromId: cash })).body, draft = (await holder.get('/transactions/' + id)).body;
  assert.deepEqual([draft.status, draft.fromId], ['DRAFT', custody], 'always from their own custody');
  assert.deepEqual((await holder.get('/transactions/my-custody')).body, { account: { id: custody, name: 'عهدة أولى' }, balance: start, pending: 200_00 });
  assert.equal((await holder.put('/transactions/' + id, { ...tx('PROJECT_EXPENSE', 250_00, more), version: 1 })).status, 200);
  assert.equal((await holder.post('/transactions/approve', { items: [{ id, version: 2 }] })).status, 403);
  const other = (await add(holder, 'ADMIN_EXPENSE', 10_00, { categoryId: category })).body.id;
  assert.equal((await acc.post('/transactions/approve', { items: [{ id, version: 2 }, { id: 999_999, version: 1 }] })).status, 404); assert.equal((await balance(custody)).balance, start, 'all or none');
  const seenBefore = await acc.post('/transactions/approve', { items: [{ id, version: 1 }] }); assert.deepEqual([seenBefore.status, seenBefore.body.code, (await balance(custody)).balance], [409, 'stale', start], 'the holder changed it after the approver looked');
  const twice = await Promise.all([acc, owner].map((b) => b.post('/transactions/approve', { items: [{ id, version: 2 }] }))); assert.deepEqual(twice.map((r) => r.status).sort(), [204, 409]);
  assert.equal((await balance(custody)).balance, start - 250_00);
  assert.equal((await holder.put('/transactions/' + id, { ...tx('PROJECT_EXPENSE', 1_00, more), version: 3 })).status, 403, 'a posted entry is out of their hands');
  assert.equal((await holder.post(`/transactions/${id}/withdraw`)).status, 409); assert.equal((await holder.post(`/transactions/${other}/withdraw`)).status, 204);
  const rejected = (await add(holder, 'ADMIN_EXPENSE', 10_00, { categoryId: category })).body.id; assert.equal((await acc.post(`/transactions/${rejected}/reject`)).status, 204);
  assert.deepEqual([(await balance(custody)).pending, (await balance(custody)).balance], [0, start - 250_00]); await soundBooks();
});
test('a custody holder sees nothing of anyone else', async () => {
  const theirs = (await add(holder, 'ADMIN_EXPENSE', 11_00, { categoryId: category })).body.id, bankTx = (await add(acc, 'BANK_FEE', 5_00)).body.id;
  for (const [m, p] of [['GET', ''], ['PUT', ''], ['POST', '/withdraw']] as const) for (const id of [theirs, bankTx]) assert.equal((await second.send(m, `/transactions/${id}${p}`, m === 'PUT' ? { ...tx('ADMIN_EXPENSE', 1, { categoryId: category }), version: 1 } : m === 'POST' ? {} : undefined)).status, 404, m + id);
  assert.equal((await second.get('/transactions/my-custody/entries')).body.items.length, 0);
  for (const p of ['/transactions', '/cash-accounts/balances', `/cash-accounts/${custody}/statement`, '/openings', '/projects']) assert.equal((await second.get(p)).status, 403, p);
  assert.equal((await add(second, 'CLIENT_RECEIPT', 100, { projectId: villa })).status, 403);
  const options = (await second.get('/transactions/options')).body; assert.deepEqual([options.accounts.map((a: any) => a.id), options.supplierDues], [[custody2], []]);
  for (const p of ['/transactions/options', '/transactions/my-custody', '/transactions/' + bankTx]) assert.equal((await engineer.get(p)).status, 403);
  await acc.post(`/transactions/${theirs}/reject`);
});
test('statement: opening, movements, running balance and closing agree with the journal', async () => {
  await owner.put('/openings', { kind: 'CASH', targetId: bank, amount: 9_000_00, was: 0 });
  await add(acc, 'BANK_FEE', 10_00, { date: '2026-01-05' }); await add(acc, 'BANK_FEE', 20_00, { date: '2026-02-05' });
  const s = (await acc.get(`/cash-accounts/${bank}/statement?from=2026-02-01&to=2026-12-31&pageSize=200`)).body;
  assert.equal(s.opening, 8_990_00); assert.equal(s.opening + s.in - s.out, s.closing); assert.equal(s.items[0].balance, s.closing); assert.equal(s.closing, (await balance(bank)).balance);
  let running = s.opening; for (const r of s.items.toReversed()) { running += r.change; assert.equal(r.balance, running); }
  const second = (await acc.get(`/cash-accounts/${bank}/statement?from=2026-02-01&to=2026-12-31&page=2&pageSize=2`)).body; assert.equal(second.items[0].balance, s.items[2].balance, 'paging keeps the balance');
});
test('cancel: reversed today, both sides stay visible', async () => {
  const { id } = (await add(acc, 'BANK_FEE', 33_00)).body, before = (await balance(bank)).balance;
  assert.equal((await holder.post(`/transactions/${id}/cancel`)).status, 403); assert.equal((await acc.post(`/transactions/${id}/cancel`)).status, 204); assert.equal((await acc.post(`/transactions/${id}/cancel`)).status, 409);
  assert.equal((await balance(bank)).balance, before + 33_00);
  assert.equal((await acc.get(`/cash-accounts/${bank}/statement?pageSize=200`)).body.items.filter((r: any) => r.transaction.id === id).length, 2); await soundBooks();
});
test('projects: locked facts, closing and reopening', async () => {
  const get = async () => (await owner.get('/projects?q=' + encodeURIComponent('فيلا'))).body.items[0], p = await get();
  assert.deepEqual([p.code, p.clientName, p.supervisionFee], ['P001', 'عميل', 5_000_00]);
  assert.equal((await owner.put('/projects/' + villa, { ...project('فيلا', { vatEnabled: true }), version: p.version })).body.fields.vatEnabled, 'locked');
  const draft = (await add(holder, 'PROJECT_EXPENSE', 9_00, expense)).body.id;
  assert.equal((await owner.del('/projects/' + villa)).body.code, 'drafts_waiting'); await acc.post(`/transactions/${draft}/reject`);
  const { id } = (await add(acc, 'PROJECT_EXPENSE', 10_00, { ...expense, fromId: cash })).body;
  assert.equal((await owner.del('/projects/' + villa)).body.result, 'archived');
  assert.equal((await add(acc, 'PROJECT_EXPENSE', 9_00, { ...expense, fromId: cash })).body.fields.projectId, 'project_closed'); assert.equal((await acc.post(`/transactions/${id}/cancel`)).body.code, 'project_closed');
  assert.deepEqual((await acc.get('/transactions/' + id)).body.can, { edit: false, cancel: false, withdraw: false, approve: false });
  await owner.post(`/projects/${villa}/restore`); assert.equal((await acc.post(`/transactions/${id}/cancel`)).status, 204);
});
test('custody accounts: one per person, closed only when empty', async () => {
  assert.equal((await owner.post('/cash-accounts', { name: 'أخرى', holderUserId: holderId })).body.fields.holderUserId, 'duplicate');
  assert.equal((await owner.post('/cash-accounts', { name: 'أخرى' })).body.fields.holderUserId, 'required');
  assert.equal((await owner.del('/cash-accounts/' + custody)).body.code, 'balance_not_zero'); assert.equal((await owner.del('/cash-accounts/' + bank)).body.code, 'account_system');
  assert.equal((await acc.post('/cash-accounts', { name: 'x', holderUserId: 1 })).status, 403);
  assert.equal((await owner.del('/cash-accounts/' + custody2)).body.result, 'deleted'); assert.equal((await second.get('/transactions/my-custody')).body.account, null);
  assert.equal((await add(second, 'ADMIN_EXPENSE', 1_00, { categoryId: category })).body.code, 'no_custody');
});
test('opening balances post against capital, by difference, and only for who may', async () => {
  const get = async (kind: string, id: number | null) => (await owner.get('/openings')).body.find((o: any) => o.kind === kind && o.targetId === id).amount;
  const set = (b: Browser, kind: string, targetId: number | null, amount: number, was: number) => b.put('/openings', { kind, targetId, amount, was });
  assert.deepEqual(await moves(async () => { await set(owner, 'SUPPLIER', supplier, 700_00, 0); }, ['2100', '3100']), [-700_00, 700_00]);
  assert.deepEqual(await moves(async () => { await set(owner, 'SUPPLIER', supplier, 500_00, 700_00); }, ['2100', '3100']), [200_00, -200_00]);
  assert.equal(await get('SUPPLIER', supplier), 500_00); assert.equal((await set(owner, 'SUPPLIER', supplier, 1, 0)).body.code, 'stale');
  assert.deepEqual(await moves(async () => { await set(owner, 'CLIENT', villa, -300_00, 0); }, ['1200', '3100']), [-300_00, 300_00]); assert.equal(await get('CLIENT', villa), -300_00);
  assert.equal((await set(acc, 'VAT', null, 1, 0)).status, 403); assert.equal((await set(owner, 'CASH', 9999, 1, 0)).body.fields.targetId, 'invalid');
  assert.ok((await acc.get('/transactions/options')).body.supplierDues.some((d: any) => d.projectId === null && d.amount === 500_00));
  assert.equal((await add(acc, 'SUPPLIER_PAYMENT', 500_00, { partyId: supplier, fromId: cash })).status, 201, 'an opening debt can be paid without a project'); await soundBooks();
});
test('preview: balance after, VAT and warnings, without saving', async () => {
  const count = async () => (await pool.query('SELECT count(*)::int n FROM transactions')).rows[0].n, n = await count(), now = (await balance(cash)).balance;
  const look = async (type: string, amount: number, more = {}) => (await acc.post('/transactions/preview', tx(type, amount, more))).body;
  await add(acc, 'PROJECT_EXPENSE', 123_45, { ...expense, fromId: cash, date: '2026-03-08' });
  const p = await look('PROJECT_EXPENSE', 123_45, { ...expense, fromId: cash }); assert.equal(p.accounts[0].after, now - 246_90); assert.deepEqual(p.warnings.map((w: any) => w.code), ['similar']);
  assert.deepEqual((await look('ADMIN_EXPENSE', 9_000_000_00, { categoryId: category, fromId: cash, date: '2090-01-01' })).warnings.map((w: any) => w.code), ['negative', 'future']);
  assert.equal((await look('CLIENT_RECEIPT', 114_00, { projectId: office })).vat, 14_00); assert.equal(await count(), n + 1);
});
test('photos: real images only, visible only to who may see the entry', async () => {
  const id = (await add(holder, 'ADMIN_EXPENSE', 12_00, { categoryId: category })).body.id, png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const send = (b: Browser, body: Buffer) => fetch(`${base}/api/transactions/${id}/photos`, { method: 'POST', headers: { cookie: b.cookie, 'content-type': 'image/png' }, body: new Uint8Array(body) });
  assert.equal((await send(holder, Buffer.from('<script>alert(1)</script>'))).status, 422); assert.equal((await send(holder, Buffer.alloc(6_000_000))).status, 413); assert.equal((await send(engineer, png)).status, 403);
  const r = await send(holder, png); assert.equal(r.status, 201); const photo = (await r.json() as { id: number }).id;
  const get = (b: Browser) => fetch(`${base}/api/transactions/${id}/photos/${photo}`, { headers: { cookie: b.cookie } });
  const back = await get(acc); assert.equal(back.headers.get('content-type'), 'image/png'); assert.deepEqual(Buffer.from(await back.arrayBuffer()), png); assert.equal((await get(second)).status, 404);
});
test('the database itself refuses to damage the books', async () => {
  const id = (await pool.query("SELECT id FROM transactions WHERE status = 'POSTED' LIMIT 1")).rows[0].id;
  await assert.rejects(pool.query('UPDATE transactions SET amount = 1 WHERE id = $1', [id]), /cannot be changed/); await assert.rejects(pool.query('DELETE FROM transactions WHERE id = $1', [id]), /never deleted/);
  await assert.rejects(pool.query('UPDATE journal_lines SET debit = 1'), /append only/); await assert.rejects(pool.query("INSERT INTO journal_entries (date, kind, created_by) SELECT '2025-12-31', 'OPENING', min(id) FROM users"), /does not balance/);
  await soundBooks();
});
