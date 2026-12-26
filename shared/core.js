// The accounting rules, read only. Pure functions: the Node API and the UI both use them.
// Everything that changes data is in actions.js.
// Money is always an integer number of piasters.
export const VAT = 0.14;

export const TYPES = {
  PROJECT_EXPENSE: { label: 'مصروف مشروع', group: 'out' },
  CONTRACTOR_PAYMENT: { label: 'دفعة مقاول', group: 'out' },
  SUPPLIER_PAYMENT: { label: 'سداد مورد', group: 'out' },
  ADMIN_EXPENSE: { label: 'مصروف إداري', group: 'out' },
  BANK_FEE: { label: 'رسوم بنك', group: 'out' },
  CLIENT_RECEIPT: { label: 'دفعة من عميل', group: 'in' },
  BANK_TO_CASH: { label: 'من البنك للخزنة', group: 'move' },
  CUSTODY_ISSUE: { label: 'صرف عهدة', group: 'move' },
  CUSTODY_RETURN: { label: 'رد عهدة', group: 'move' },
  SUPPLIER_INVOICE: { label: 'فاتورة مورد آجلة', group: 'credit' },
};
export const CUSTODY_TYPES = ['PROJECT_EXPENSE', 'CONTRACTOR_PAYMENT', 'ADMIN_EXPENSE'];
const ACCOUNT_NAMES = {
  1200: 'حسابات العملاء', 2100: 'الموردون', 2200: 'ضريبة القيمة المضافة', 3100: 'رأس المال والأرباح المرحّلة',
  4100: 'إيرادات المشروعات', 5100: 'تكلفة مشروعات: خامات', 5200: 'تكلفة مشروعات: مصنعيات', 6900: 'مصاريف بنكية',
};

export const find = (list, id) => list.find((x) => x.id === id);
export const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);
const byDate = (a, b) => a.date.localeCompare(b.date);
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const dayBefore = (d) => new Date(Date.parse(d) - 864e5).toISOString().slice(0, 10);
export const accountName = (s, code) => ACCOUNT_NAMES[code] || find(s.accounts.map((a) => ({ ...a, id: a.code })), code)?.name || find(s.categories.map((c) => ({ ...c, id: c.code })), code)?.name;
export const fmt = (p) => (p / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });

/* ---------- posting ---------- */

export const netOfVat = (amount) => Math.round(amount / (1 + VAT));

/** Journal lines for one transaction: [{ code, debit, credit, projectId, partyId }] */
export function post(s, t) {
  const cash = (id) => find(s.accounts, id).code;
  const dim = { projectId: t.projectId, partyId: t.partyId };
  const pair = (dr, cr) => [{ code: dr, debit: t.amount, credit: 0, ...dim }, { code: cr, debit: 0, credit: t.amount, ...dim }];
  const cost = t.costType === 'LABOUR' ? '5200' : '5100';
  switch (t.type) {
    case 'CLIENT_RECEIPT': {
      if (!find(s.projects, t.projectId).vat) return pair(cash('bank'), '1200');
      const net = netOfVat(t.amount);
      return [
        { code: cash('bank'), debit: t.amount, credit: 0, ...dim },
        { code: '1200', debit: 0, credit: net, ...dim },
        { code: '2200', debit: 0, credit: t.amount - net, ...dim },
      ];
    }
    case 'BANK_TO_CASH': case 'CUSTODY_ISSUE': case 'CUSTODY_RETURN': return pair(cash(t.to), cash(t.from));
    case 'PROJECT_EXPENSE': return pair(cost, cash(t.from));
    case 'CONTRACTOR_PAYMENT': return pair('5200', cash(t.from));
    case 'SUPPLIER_INVOICE': return pair('5100', '2100');
    case 'SUPPLIER_PAYMENT': return pair('2100', cash(t.from));
    case 'ADMIN_EXPENSE': return pair(find(s.categories, t.categoryId).code, cash(t.from));
    case 'BANK_FEE': return pair('6900', cash('bank'));
    default: throw new Error('Unknown transaction type ' + t.type);
  }
}

/** Posted movements. A cancelled transaction stays, and a reversing one is added on the cancel date. */
export function movements(s, to = '9999') {
  // An edited transaction is reversed on its own date and replaced, so period totals stay right.
  const out = [];
  for (const t of s.transactions) {
    if (t.status !== 'POSTED' && t.status !== 'CANCELLED') continue;
    out.push({ ...t, tx: t, sign: 1, key: String(t.id) });
    if (t.status === 'CANCELLED') out.push({ ...t, tx: t, sign: -1, key: t.id + 'R', date: t.cancelledOn, description: 'إلغاء: ' + (t.description || TYPES[t.type].label) });
  }
  return out.filter((m) => m.date <= to).sort((a, b) => byDate(a, b) || a.id - b.id);
}

/** Hides the reversed half of an edit. The pair nets to zero on one date, so balances do not change. */
export const visible = (rows) => rows.filter((m) => !m.tx.replacedBy);

export const journal = (s, to) => movements(s, to).map((m) => ({
  date: m.date, id: m.id,
  lines: post(s, m.tx).map((l) => (m.sign > 0 ? l : { ...l, debit: l.credit, credit: l.debit })),
}));

/* ---------- cash ---------- */

export function statement(s, accountId, from = '0000', to = '9999') {
  let balance = find(s.accounts, accountId).opening;
  let opening = balance;
  const rows = [];
  for (const m of movements(s, to)) {
    const dir = m.to === accountId ? 1 : m.from === accountId ? -1 : 0;
    if (!dir) continue;
    const change = dir * m.sign * m.amount;
    balance += change;
    if (m.date < from) { opening = balance; continue; }
    rows.push({ ...m, in: change > 0 ? change : 0, out: change < 0 ? -change : 0, balance });
  }
  return { opening, rows, closing: balance };
}
export const balance = (s, accountId, to) => statement(s, accountId, undefined, to).closing;

/* ---------- projects ---------- */

export const contractValue = (p, to = '9999') => (p.contractType === 'FIXED' ? sum(p.boq.filter((b) => b.date <= to), (b) => b.amount) + (p.boq.some((b) => b.date <= to) ? p.fee : 0) : null);
export const progressOf = (p, to = '9999') => p.progress.filter((x) => x.date <= to).sort(byDate).at(-1)?.percent ?? 0;

const COST = ['PROJECT_EXPENSE', 'CONTRACTOR_PAYMENT', 'SUPPLIER_INVOICE'];
export const costRows = (s, projectId, to) => movements(s, to).filter((m) => m.projectId === projectId && COST.includes(m.type));
const total = (rows) => sum(rows, (m) => m.sign * m.amount);

export function revenue(s, p, to) {
  return p.contractType === 'FIXED'
    ? Math.round((contractValue(p, to) * progressOf(p, to)) / 100)
    : Math.round(total(costRows(s, p.id, to)) * (1 + p.rate / 100));
}

export function projectCard(s, p, to) {
  const rows = costRows(s, p.id, to);
  const cost = total(rows);
  const receipts = movements(s, to).filter((m) => m.projectId === p.id && m.type === 'CLIENT_RECEIPT');
  const paidGross = total(receipts);
  const paid = sum(receipts, (m) => m.sign * (p.vat ? netOfVat(m.amount) : m.amount));
  const rev = revenue(s, p, to);
  const value = contractValue(p, to);
  const ids = s.workItems.map((w) => w.id).filter((id) => p.budget.some((b) => b.workItemId === id) || rows.some((r) => r.workItemId === id));
  const items = ids.map((id) => {
    const b = p.budget.find((x) => x.workItemId === id) || { materials: 0, labour: 0 };
    const mine = rows.filter((r) => r.workItemId === id);
    const materials = total(mine.filter((r) => r.costType === 'MATERIALS'));
    const labour = total(mine.filter((r) => r.costType === 'LABOUR'));
    return { id, name: find(s.workItems, id).name, expMaterials: b.materials, expLabour: b.labour, materials, labour, expected: b.materials + b.labour, actual: materials + labour };
  });
  return {
    value, paid, paidGross, cost, revenue: rev, profit: rev - cost, progress: progressOf(p, to), items,
    remaining: value === null ? null : value - paid,      // FIXED: still to collect (net of VAT)
    clientBalance: paid - rev,                            // > 0 advance held, < 0 client owes us
    expected: sum(items, (i) => i.expected),
    contracts: s.contracts.filter((c) => c.projectId === p.id).map((c) => contractCard(s, c, to)),
    payables: s.parties.filter((x) => x.type === 'SUPPLIER').map((x) => ({ party: x, due: supplierDue(s, x.id, p.id, to) })).filter((x) => x.due),
  };
}

/* ---------- contractors & suppliers ---------- */

export function contractCard(s, c, to = '9999') {
  const lines = c.lines.map((l) => {
    const pr = l.progress.filter((x) => x.date <= to).sort(byDate);
    const qty = sum(pr, (x) => x.qty);
    const payout = pr.at(-1)?.payout ?? 0;
    return { ...l, pr, done: qty, payout, value: Math.round((qty * l.rate * payout) / 100) };
  });
  const last = lines.flatMap((l) => l.pr.map((x) => x.date)).sort().at(-1);
  for (const l of lines) { l.current = sum(l.pr.filter((x) => x.date === last), (x) => x.qty); l.previous = l.done - l.current; }
  const payments = movements(s, to).filter((m) => m.contractId === c.id);
  const value = sum(lines, (l) => l.value);
  const paid = total(payments);
  return {
    ...c, lines, payments, value, paid, due: value - paid, lastDate: last,
    agreed: sum(c.lines, (l) => Math.round(l.qty * l.rate)),
    party: find(s.parties, c.partyId), project: find(s.projects, c.projectId), workItem: find(s.workItems, c.workItemId),
  };
}
export const supplierDue = (s, partyId, projectId, to) =>
  sum(movements(s, to).filter((m) => m.partyId === partyId && (!projectId || m.projectId === projectId)),
    (m) => m.sign * (m.type === 'SUPPLIER_INVOICE' ? m.amount : m.type === 'SUPPLIER_PAYMENT' ? -m.amount : 0));

/* ---------- financial statements ---------- */

export function trialBalance(s, to) {
  const net = {};
  const add = (code, v) => { net[code] = (net[code] || 0) + v; };
  for (const a of s.accounts) { add(a.code, a.opening); add('3100', -a.opening); }
  for (const e of journal(s, to)) for (const l of e.lines) add(l.code, l.debit - l.credit);
  for (const p of s.projects) { const r = revenue(s, p, to); add('1200', r); add('4100', -r); }
  return Object.entries(net).filter(([, v]) => v).sort().map(([code, v]) => ({ code, name: accountName(s, code), debit: v > 0 ? v : 0, credit: v < 0 ? -v : 0 }));
}

export function incomeStatement(s, from, to) {
  const before = dayBefore(from);
  const projects = s.projects.map((p) => {
    const rev = revenue(s, p, to) - revenue(s, p, before);
    const cost = total(costRows(s, p.id, to)) - total(costRows(s, p.id, before));
    return { id: p.id, name: p.name, revenue: rev, cost, profit: rev - cost };
  }).filter((x) => x.revenue || x.cost);
  const inRange = movements(s, to).filter((m) => m.date >= from);
  const admin = s.categories.map((c) => ({ id: c.id, name: c.name, amount: total(inRange.filter((m) => m.categoryId === c.id)) }));
  admin.push({ id: 'fee', name: 'مصاريف بنكية', amount: total(inRange.filter((m) => m.type === 'BANK_FEE')) });
  const rev = sum(projects, (x) => x.revenue), cost = sum(projects, (x) => x.cost), adm = sum(admin, (x) => x.amount);
  return { projects, admin: admin.filter((x) => x.amount), revenue: rev, cost, gross: rev - cost, adminTotal: adm, net: rev - cost - adm };
}

export function balanceSheet(s, to) {
  const tb = trialBalance(s, to).map((r) => ({ ...r, v: r.debit - r.credit }));
  const clients = s.projects.map((p) => projectCard(s, p, to).clientBalance);
  const owed = -sum(clients.filter((v) => v < 0), (v) => v), advances = sum(clients.filter((v) => v > 0), (v) => v);
  const get = (code) => tb.find((r) => r.code === code)?.v || 0;
  const assets = [...s.accounts.map((a) => ({ name: a.name, amount: get(a.code) })), { name: 'مستحق على العملاء', amount: owed }];
  const profit = -sum(tb.filter((r) => /^[456]/.test(r.code)), (r) => r.v);
  const liabilities = [{ name: 'دفعات مقدمة من العملاء', amount: advances }, { name: 'مستحق للموردين', amount: -get('2100') }, { name: 'ضريبة القيمة المضافة', amount: -get('2200') }];
  const equity = [{ name: 'رأس المال والأرباح المرحّلة', amount: -get('3100') }, { name: 'صافي ربح الفترة', amount: profit }];
  return { assets, liabilities, equity, totalAssets: sum(assets, (x) => x.amount), totalOther: sum([...liabilities, ...equity], (x) => x.amount) };
}

/* ---------- smart review ---------- */

export function alerts(s, today) {
  const out = [];
  const warn = (id, title, detail, link) => out.push({ id, title, detail, link });
  const posted = s.transactions.filter((t) => t.status === 'POSTED');
  for (const a of s.accounts) {
    const st = statement(s, a.id);
    if (st.closing < 0) warn('neg-' + a.id, `رصيد ${a.name} بالسالب`, `الرصيد ${fmt(st.closing)}`, 'ledger-' + a.id);
    const last = st.rows.at(-1);
    if (a.type === 'SUB_CUSTODY' && st.closing > 0 && last && daysBetween(last.date, today) > 30)
      warn('old-' + a.id, `${a.name} مفتوحة من ${daysBetween(last.date, today)} يوم`, `باقي ${fmt(st.closing)} بدون تسوية`, 'ledger-' + a.id);
  }
  const spend = posted.filter((t) => COST.includes(t.type));
  for (let i = 0; i < spend.length; i++) for (let j = i + 1; j < spend.length; j++) {
    const a = spend[i], b = spend[j];
    if (a.amount !== b.amount || a.projectId !== b.projectId || Math.abs(daysBetween(a.date, b.date)) > 3) continue;
    if (a.type === b.type ? a.workItemId !== b.workItemId : a.type !== 'SUPPLIER_INVOICE' && b.type !== 'SUPPLIER_INVOICE') continue;
    if (a.costType !== b.costType && a.type === b.type) continue;
    warn(`dup-${a.id}-${b.id}`, 'مصروف ممكن يكون متكرر', `${fmt(a.amount)} مرتين في ${find(s.projects, a.projectId).name}: ${b.description || TYPES[b.type].label}`, 'tx-' + Math.max(a.id, b.id));
  }
  for (const t of posted) if (t.replaces) warn('edit-' + t.id, 'حركة معتمدة اتعدلت', `${t.description || TYPES[t.type].label}: ${fmt(t.amount)}`, 'tx-' + t.id);
  for (const c of s.contracts) {
    const card = contractCard(s, c);
    if (card.due < 0) warn('over-' + c.id, `${card.party.name} قبض أكتر من المستخلص`, `زيادة ${fmt(-card.due)} في ${card.project.name}`, 'statement-' + c.id);
  }
  for (const p of s.projects.filter((x) => x.status === 'ACTIVE')) {
    const card = projectCard(s, p);
    for (const i of card.items) {
      if (!i.expected) continue;
      const pct = Math.round((i.actual / i.expected) * 100);
      if (i.actual > i.expected) warn(`b100-${p.id}-${i.id}`, `بند ${i.name} عدّى المتوقع`, `${p.name}: ${fmt(i.actual)} من ${fmt(i.expected)}`, 'project-' + p.id);
      else if (pct > 90) warn(`b90-${p.id}-${i.id}`, `بند ${i.name} قرّب يخلص`, `${p.name}: اتصرف ${pct}% من المتوقع`, 'project-' + p.id);
    }
    if (p.contractType === 'PERCENTAGE' && card.cost && card.clientBalance <= 0)
      warn('exh-' + p.id, 'رصيد العميل خلص', `${p.name}: مستحق عليه ${fmt(-card.clientBalance)}`, 'project-' + p.id);
    if (p.contractType === 'FIXED' && card.expected && (card.cost / card.expected) * 100 - card.progress > 15)
      warn('lag-' + p.id, 'المصروف أسرع من الإنجاز', `${p.name}: اتصرف ${Math.round((card.cost / card.expected) * 100)}% والإنجاز ${card.progress}%`, 'project-' + p.id);
  }
  return out.filter((a) => !s.dismissed[a.id]);
}

/** Money in from clients and money out, per month. Transfers between our own accounts are not counted. */
export function cashFlow(s, months) {
  const rows = movements(s);
  const pick = (m, group) => total(rows.filter((r) => r.date.startsWith(m) && TYPES[r.type].group === group));
  return months.map((m) => ({ month: m, in: pick(m, 'in'), out: pick(m, 'out') }));
}
/** Months from January 2026 to today, or to the last recorded date if that is later. */
export function monthsTo(s, today) {
  const end = [today, ...s.transactions.flatMap((t) => [t.date, t.cancelledOn || '']), ...s.projects.flatMap((p) => p.progress.map((x) => x.date))].sort().at(-1).slice(0, 7);
  const out = [];
  for (let y = 2026, m = 1; ; m === 12 ? (y++, m = 1) : m++) {
    const id = y + '-' + String(m).padStart(2, '0');
    if (id > end) return out;
    out.push(id);
  }
}
export const pendingOf = (s, accountId) => sum(s.transactions.filter((t) => t.status === 'DRAFT' && t.from === accountId), (t) => t.amount);
