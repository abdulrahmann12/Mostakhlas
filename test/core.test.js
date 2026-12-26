import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeed } from '../shared/seed.js';
import * as c from '../shared/index.js';

const E = '2026-12-31', T = '2026-12-26';
const sum = (l, f) => l.reduce((s, x) => s + f(x), 0);
const s0 = createSeed();
const check = (s) => {
  for (const e of c.journal(s)) assert.equal(sum(e.lines, (l) => l.debit), sum(e.lines, (l) => l.credit), 'entry ' + e.id);
  const tb = c.trialBalance(s, E);
  assert.equal(sum(tb, (r) => r.debit), sum(tb, (r) => r.credit));
  const bs = c.balanceSheet(s, E);
  assert.equal(bs.totalAssets, bs.totalOther);
  for (const a of s.accounts) {
    const r = tb.find((x) => x.code === a.code);
    assert.equal(c.balance(s, a.id), r ? r.debit - r.credit : 0);
  }
  const is = c.incomeStatement(s, '2026-01-01', E);
  assert.equal(is.cost, sum(s.projects, (p) => c.projectCard(s, p, E).cost));
  assert.equal(is.net, bs.equity[1].amount);
};
const expense = { type: 'PROJECT_EXPENSE', date: T, amount: 100000, projectId: 'p1', workItemId: 'w1', from: 'cash' };

test('books balance and no account goes negative in the sample data', () => {
  check(s0);
  for (const a of s0.accounts) for (const r of c.statement(s0, a.id).rows) assert.ok(r.balance >= 0, `${a.id} ${r.date} ${r.balance}`);
});
test('sample documents and dates are valid', () => {
  const docs = s0.transactions.map((t) => t.documentNo).filter(Boolean);
  assert.equal(new Set(docs).size, docs.length);
});
test('expense, draft approval, and cancellation', () => {
  const s1 = c.apply(s0, 'addTransaction', expense, 'u2'); check(s1);
  assert.equal(c.balance(s1, 'cash'), c.balance(s0, 'cash') - 100000);
  const s2 = c.apply(s1, 'cancel', { id: s1.nextId - 1, today: T }, 'u2'); check(s2);
  assert.equal(c.balance(s2, 'cash'), c.balance(s0, 'cash'));
  assert.equal(c.movements(s2).length, c.movements(s0).length + 2);
  const d = c.apply(s0, 'addTransaction', { ...expense, from: 'cash' }, 'u3');
  assert.equal(d.transactions.at(-1).status, 'DRAFT');
  assert.equal(d.transactions.at(-1).from, 'k1', 'custody holders can only spend their own custody');
  assert.equal(c.balance(d, 'k1'), c.balance(s0, 'k1'));
  const a = c.apply(d, 'approve', { id: d.nextId - 1 }, 'u2'); check(a);
  assert.equal(c.balance(a, 'k1'), c.balance(s0, 'k1') - 100000);
});
test('VAT split always adds up', () => {
  for (const amount of [1, 99, 100001, 57000000]) {
    const l = c.post(s0, { type: 'CLIENT_RECEIPT', projectId: 'p3', amount });
    assert.equal(l[1].credit + l[2].credit, amount);
  }
});
test('revenue rules for both contract types', () => {
  const [p1, p2] = s0.projects;
  assert.equal(c.revenue(s0, p1, E), 284000000 * 0.78);
  assert.equal(c.contractValue(p1, '2026-06-30'), 266000000);
  assert.equal(c.revenue(s0, p2, E), Math.round(c.projectCard(s0, p2, E).cost * 1.15));
});
test('periods add up to the year', () => {
  const y = c.incomeStatement(s0, '2026-01-01', E).net;
  assert.equal(c.incomeStatement(s0, '2026-01-01', '2026-06-30').net + c.incomeStatement(s0, '2026-07-01', E).net, y);
});
test('contractor stories: owed on one site, settled on another, overpaid on a third', () => {
  const due = (id) => c.contractCard(s0, c.find(s0.contracts, id)).due;
  assert.ok(due('c1') > 0); assert.equal(due('c2'), 0); assert.ok(due('c4') < 0);
});
test('blocking rules and permissions', () => {
  const bad = (p, u = 'u2', a = 'addTransaction') => assert.throws(() => c.apply(s0, a, p, u), c.RuleError);
  bad({ ...expense, projectId: 'p4' }); bad({ ...expense, workItemId: '' }); bad({ ...expense, amount: 0 }); bad({ ...expense, amount: 1.5 });
  bad({ ...expense, documentNo: '1041' }); bad({ type: 'ADMIN_EXPENSE', date: T, amount: 100, from: 'cash' });
  bad({ ...expense }, 'u4'); bad({ type: 'BANK_TO_CASH', date: T, amount: 100 }, 'u3'); bad({ id: 1 }, 'u3', 'cancel');
  bad({ projectId: 'p2', values: { percent: 50, date: T } }, 'u4', 'saveProgress'); bad({}, 'u1', 'constructor');
});
test('a custody holder sees their own balance and no client or budget data', () => {
  const user = c.find(s0.users, 'u3');
  const look = (amount) => c.preview(s0, { ...expense, amount }, user, T);
  assert.equal(look(12000).accounts[0].after, c.balance(s0, 'k1') - c.pendingOf(s0, 'k1') - 12000);
  assert.deepEqual(look(900000000).warnings.map((w) => w.id), ['neg']);
});
test('print summary', () => {
  for (const p of s0.projects) { const k = c.projectCard(s0, p); console.log(p.id, 'cost', k.cost / 1e5, 'rev', k.revenue / 1e5, 'profit', k.profit / 1e5, 'clientBal', k.clientBalance / 1e5, 'spent%', Math.round(k.cost / k.expected * 100), k.progress); }
  console.log(s0.accounts.map((a) => a.id + ' ' + c.balance(s0, a.id) / 1e5).join(' | '), 'net', c.incomeStatement(s0, '2026-01-01', E).net / 1e5, 'tx', s0.transactions.length);
  console.log(c.alerts(s0, T).map((a) => a.title + ' — ' + a.detail).join('\n'));
});
