import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeed } from '../shared/seed.js';
import * as c from '../shared/index.js';

const T = '2026-12-26', E = '2026-12-31', s0 = createSeed();
const sum = (l, f) => l.reduce((a, x) => a + f(x), 0);
const check = (s) => {
  for (const e of c.journal(s)) assert.equal(sum(e.lines, (l) => l.debit), sum(e.lines, (l) => l.credit));
  const bs = c.balanceSheet(s, E); assert.equal(bs.totalAssets, bs.totalOther);
  assert.equal(c.incomeStatement(s, '2026-01-01', E).net, bs.equity[1].amount);
  for (const p of s.projects) c.projectCard(s, p); for (const k of s.contracts) c.contractCard(s, k); c.alerts(s, T);
  return s;
};
const run = (s, a, p, u = 'u1') => check(c.apply(s, a, p, u));
const bad = (s, a, p, u = 'u1', field) => assert.throws(() => c.apply(s, a, p, u), (e) => e instanceof c.RuleError && (!field || field in e.fields), `${a} ${JSON.stringify(p)}`);
const save = (s, entity, values, id, u) => run(s, 'save', { entity, id, values }, u);
const tx = (s, f) => s.transactions.find(f);
const input = (t) => ({ ...t, custodyId: t.type === 'CUSTODY_ISSUE' ? t.to : t.from });

const SAMPLES = {
  clients: { name: 'عميل جديد' }, parties: { name: 'مقاول جديد', type: 'CONTRACTOR' }, workItems: { name: 'زجاج' }, categories: { name: 'ضيافة' }, accounts: { name: 'عهدة جديدة', opening: 5000 },
  users: { name: 'مهندس جديد', role: 'ENGINEER', projectIds: ['p1'] }, projects: { name: 'مشروع جديد', clientId: 'cl1', contractType: 'PERCENTAGE', rate: 12, vat: false },
};
for (const [entity, values] of Object.entries(SAMPLES)) test(`create, edit and delete: ${entity}`, () => {
  let s = save(s0, entity, values); const id = s.lastId;
  assert.equal(c.find(s[entity], id).name, values.name);
  bad(s, 'save', { entity, values }, 'u1', 'name'); bad(s, 'save', { entity, values: { ...values, name: ' ' } }, 'u1', 'name');
  bad(s, 'save', { entity, values }, 'u3'); bad(s, 'remove', { entity, id }, 'u4');
  s = save(s, entity, { ...values, name: 'اسم معدل', opening: 0 }, id);
  assert.equal(c.find(s[entity], id).name, 'اسم معدل');
  assert.ok(s.audit.at(-1).changes.length);
  s = run(s, 'remove', { entity, id });
  assert.equal(c.find(s[entity], id), undefined);
});
test('used records are archived, hidden from new entries, and can come back', () => {
  for (const [entity, id] of [['clients', 'cl1'], ['parties', 's-amal'], ['workItems', 'w7'], ['categories', 'a1'], ['users', 'u4']]) {
    const s = run(s0, 'remove', { entity, id });
    assert.ok(c.find(s[entity], id).archived, entity);
    assert.ok(!c.find(run(s, 'restore', { entity, id })[entity], id).archived);
  }
  const s = run(s0, 'remove', { entity: 'workItems', id: 'w7' });
  bad(s, 'addTransaction', { type: 'PROJECT_EXPENSE', date: T, amount: 100, projectId: 'p1', workItemId: 'w7', from: 'cash' }, 'u2', 'workItemId');
  const old = tx(s, (t) => t.workItemId === 'w7' && t.status === 'POSTED' && t.projectId === 'p1');
  run(s, 'editTransaction', { ...input(old), amount: 777 });
});
test('delete is refused where it would break the books', () => {
  bad(s0, 'remove', { entity: 'accounts', id: 'bank' }); bad(s0, 'remove', { entity: 'accounts', id: 'k1' });
  bad(s0, 'remove', { entity: 'users', id: 'u1' }); bad(s0, 'save', { entity: 'users', id: 'u1', values: { name: 'x', role: 'ACCOUNTANT' } });
  bad(s0, 'save', { entity: 'users', values: { name: 'x', role: 'CUSTODY', accountId: 'k1' } }, 'u1', 'accountId');
  bad(s0, 'save', { entity: 'users', values: SAMPLES.users }, 'u2'); bad(s0, 'removeContract', { id: 'c1' });
  bad(s0, 'save', { entity: '__proto__', values: {} }); bad(s0, 'toString', {});
});
test('a project with recorded progress is closed, not deleted', () => {
  let s = save(s0, 'projects', { name: 'ج', clientId: 'cl1', contractType: 'FIXED', boqAmount: 100000, boqDate: '2026-01-05', fee: 0 }); const id = s.lastId;
  s = run(run(s, 'saveProgress', { projectId: id, values: { percent: 50, date: T } }), 'remove', { entity: 'projects', id });
  assert.equal(c.find(s.projects, id).status, 'CLOSED');
});
test('codes are unique and never reused', () => {
  const a = save(s0, 'categories', { name: 'أ' }), code = c.find(a.categories, a.lastId).code;
  const b = save(run(a, 'remove', { entity: 'categories', id: a.lastId }), 'categories', { name: 'ب' });
  assert.notEqual(c.find(b.categories, b.lastId).code, code);
});
test('project terms lock after posting, other fields stay editable', () => {
  const p = c.find(s0.projects, 'p3');
  for (const change of [{ vat: false }, { contractType: 'PERCENTAGE', rate: 10 }]) bad(s0, 'save', { entity: 'projects', id: 'p3', values: { ...p, ...change } });
  assert.equal(c.find(save(s0, 'projects', { ...p, location: 'أكتوبر' }, 'p3').projects, 'p3').location, 'أكتوبر');
});
test('editing a posted amount: reversed on its own date, totals move by the difference only', () => {
  const old = tx(s0, (t) => t.type === 'PROJECT_EXPENSE' && t.date.startsWith('2026-03') && t.from === 'cash');
  const s = run(s0, 'editTransaction', { ...input(old), amount: old.amount + 1000 }, 'u2');
  const cost = (x, a, b) => c.incomeStatement(x, a, b).cost;
  assert.equal(cost(s, '2026-03-01', '2026-03-31'), cost(s0, '2026-03-01', '2026-03-31') + 1000);
  assert.equal(cost(s, '2026-04-01', E), cost(s0, '2026-04-01', E));
  assert.equal(c.balance(s, 'cash'), c.balance(s0, 'cash') - 1000);
  assert.equal(c.visible(c.movements(s)).length, c.movements(s0).length);
  assert.ok(c.alerts(s, T).some((a) => a.id === 'edit-' + s.lastId));
  bad(s, 'editTransaction', { ...input(old), amount: 5 });
});
test('editing only the text keeps the same entry', () => {
  const old = tx(s0, (t) => t.type === 'PROJECT_EXPENSE' && t.projectId === 'p1');
  const s = run(s0, 'editTransaction', { ...input(old), description: 'بيان جديد' });
  assert.equal(s.lastId, old.id); assert.equal(s.transactions.length, s0.transactions.length);
  bad(s0, 'editTransaction', input(old));
});
test('every transaction type can be edited', () => {
  for (const type of Object.keys(c.TYPES)) {
    const old = tx(s0, (t) => t.type === type && t.status === 'POSTED' && c.find(s0.projects, t.projectId)?.status !== 'CLOSED');
    run(s0, 'editTransaction', { ...input(old), amount: old.amount + 100 });
  }
});
test('drafts: holder edits and withdraws only their own, with no accounting effect', () => {
  const d = tx(s0, (t) => t.status === 'DRAFT');
  assert.equal(run(s0, 'editTransaction', { ...input(d), amount: 5000 }, 'u3').transactions.length, s0.transactions.length);
  const w = run(s0, 'withdraw', { id: d.id }, 'u3');
  assert.equal(c.movements(w).length, c.movements(s0).length); assert.equal(c.balance(w, 'k1'), c.balance(s0, 'k1'));
  bad(s0, 'editTransaction', { ...input(tx(s0, (t) => t.createdBy === 'u3' && t.status === 'POSTED')), amount: 1 }, 'u3');
  const other = c.apply(s0, 'addTransaction', { type: 'PROJECT_EXPENSE', date: T, amount: 100, projectId: 'p1', workItemId: 'w1' }, 'u3'); other.transactions.at(-1).createdBy = 'u9';
  bad(other, 'withdraw', { id: other.lastId }, 'u3');
  const all = run(s0, 'approve', { ids: s0.transactions.filter((t) => t.status === 'DRAFT').map((t) => t.id) }, 'u2');
  assert.ok(!all.transactions.some((t) => t.status === 'DRAFT'));
});
test('BOQ versions, budget and progress', () => {
  const p = (s) => c.find(s.projects, 'p1'), v = { kind: 'AMENDMENT', date: T, amount: -500000, note: '' };
  let s = run(s0, 'saveBoq', { projectId: 'p1', values: v });
  assert.equal(c.contractValue(p(s)), c.contractValue(p(s0)) - 500000);
  const id = p(s).boq.at(-1).id;
  s = run(s, 'saveBoq', { projectId: 'p1', id, values: { ...v, amount: 100000 } });
  assert.equal(c.contractValue(p(run(s, 'removeBoq', { projectId: 'p1', id }))), c.contractValue(p(s0)));
  bad(s0, 'saveBoq', { projectId: 'p1', values: { ...v, kind: 'ORIGINAL', amount: 1 } }, 'u1', 'kind'); bad(s0, 'saveBoq', { projectId: 'p2', values: v }); bad(s0, 'saveBoq', { projectId: 'p4', values: v });
  s = run(s0, 'saveBudget', { projectId: 'p1', values: { workItemId: 'w12', materials: 100, labour: 0 } });
  s = run(s, 'saveBudget', { projectId: 'p1', id: 'w12', values: { workItemId: 'w12', materials: 200, labour: 50, reason: 'زيادة' } });
  s = run(s, 'removeBudget', { projectId: 'p1', id: 'w12' });
  assert.equal(p(s).budgetHistory.length, 3); assert.equal(p(s).budget.length, p(s0).budget.length);
  s = run(s0, 'saveProgress', { projectId: 'p1', values: { percent: 80, date: T } }, 'u4');
  s = run(s, 'saveProgress', { projectId: 'p1', values: { percent: 81, date: T } }, 'u4');
  assert.equal(p(s).progress.length, p(s0).progress.length + 1); assert.equal(c.progressOf(p(s)), 81);
  assert.equal(c.progressOf(p(run(s, 'removeProgress', { projectId: 'p1', id: p(s).progress.at(-1).id }, 'u4'))), 78);
  bad(s0, 'saveProgress', { projectId: 'p2', values: { percent: 1, date: T } }, 'u4');
});
test('contracts and statements', () => {
  const line = { description: 'توريد', unit: 'م²', qty: 10, rate: 10000 };
  let s = run(s0, 'saveContract', { values: { projectId: 'p5', partyId: 'c-saeed', workItemId: 'w5', lines: [line] } }); const id = s.lastId;
  const k = (x) => c.contractCard(x, c.find(x.contracts, id)), lid = k(s).lines[0].id;
  assert.equal(k(s).value, 0);
  s = run(s, 'saveStatement', { contractId: id, date: '2026-12-01', lines: [{ id: lid, qty: 4, payout: 50 }] }); assert.equal(k(s).value, 20000);
  bad(s, 'saveStatement', { contractId: id, date: '2026-12-01', lines: [{ id: lid, qty: 1, payout: 50 }] }, 'u1', 'date');
  s = run(s, 'saveStatement', { contractId: id, date: '2026-12-02', originalDate: '2026-12-01', lines: [{ id: lid, qty: 5, payout: 100 }] }); assert.equal(k(s).value, 50000);
  bad(s, 'saveContract', { id, values: { projectId: 'p1', partyId: 'c-saeed', workItemId: 'w5', lines: [{ ...line, id: lid }] } }, 'u1', 'projectId');
  bad(s, 'saveContract', { id, values: { projectId: 'p5', partyId: 'c-saeed', workItemId: 'w5', lines: [line] } }, 'u1', 'lines');
  s = run(s, 'removeStatement', { contractId: id, date: '2026-12-02' }); assert.equal(k(s).value, 0);
  assert.equal(run(s, 'removeContract', { id }).contracts.length, s0.contracts.length);
});
test('closing a project: refused with drafts, blocks changes, reopens', () => {
  bad(s0, 'closeProject', { id: 'p1' });
  const s = run(s0, 'closeProject', { id: 'p2' });
  bad(s, 'cancel', { id: tx(s, (t) => t.projectId === 'p2').id, today: T }); bad(s, 'saveBudget', { projectId: 'p2', values: { workItemId: 'w1', materials: 1 } });
  assert.equal(c.find(run(s, 'restore', { entity: 'projects', id: 'p2' }).projects, 'p2').status, 'ACTIVE');
});
test('old saved data still opens', () => {
  const v1 = structuredClone(s0); delete v1.version; delete v1.retiredCodes;
  for (const p of v1.projects) { delete p.budgetHistory; for (const x of [...p.boq, ...p.progress]) delete x.id; }
  const s = c.migrate(v1); check(s); run(s, 'removeProgress', { projectId: 'p1', id: s.projects[0].progress[0].id });
});
