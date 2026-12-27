import { type FinancialStatement, type StatementKey, type StatementLabel, type FinancialLine, type StatementTable, type TransactionType, dayBefore } from '@mostakhlas/shared';
import type { SQL } from 'drizzle-orm';
import { type Db, db, many, sql } from '../../core/db.ts';
import { toPiasters, upTo } from '../../core/money.ts';
import { ACCOUNT } from '../transactions/posting.ts';
import { type ProjectRevenue, revenueAt, sumOf, withoutValue } from './revenue.ts';

interface Range { from: string | null; to: string | null }
interface Balance { id: number; code: string; name: string; nameEn: string | null; type: string; /** Debits minus credits. */ net: number }
type Result = Pick<FinancialStatement, 'tables' | 'unposted' | 'noValue'>;

const head = (label: StatementLabel): FinancialLine => ({ style: 'head', label, amounts: [] });
const line = (label: StatementLabel, ...amounts: number[]): FinancialLine => ({ style: 'line', label, amounts });
const total = (label: StatementLabel, ...amounts: number[]): FinancialLine => ({ style: 'total', label, amounts });
const account = (a: Omit<Balance, 'net'>, ...amounts: number[]): FinancialLine => ({ style: 'line', code: a.code, name: a.name, nameEn: a.nameEn, accountId: a.id, amounts });
const table = (columns: StatementTable['columns'], lines: FinancialLine[], key: StatementTable['key'] = 'main'): StatementTable => ({ key, columns, lines });

/** "e" is the entry and "l" the line in the condition. Accounts at zero are left out. */
const balances = (on: Db, condition: SQL) => many<Balance>(on, sql`SELECT a.id, a.code, a.name, a.name_en AS "nameEn", a.type, ${toPiasters(sql`sum(l.debit - l.credit)`)} AS net
  FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id JOIN accounts a ON a.id = l.account_id WHERE ${condition} GROUP BY a.id HAVING sum(l.debit - l.credit) <> 0 ORDER BY a.code`);
const inside = ({ from, to }: Range) => sql`e.kind <> 'OPENING' AND ${from === null ? sql`true` : sql`e.date >= ${from}::date`} AND ${upTo(sql`e.date`, to)}`;
const before = ({ from }: Range) => (from === null ? sql`e.kind = 'OPENING'` : sql`e.date < ${from}::date`);
/** Project revenue at the end of the period, and the day before it started. */
const revenues = async (on: Db, { from, to }: Range): Promise<[ProjectRevenue[], Map<number, ProjectRevenue>]> => [await revenueAt(on, to), new Map((from === null ? [] : await revenueAt(on, dayBefore(from))).map((p) => [p.id, p]))];

/** Revenue is what was earned in the period, posted or not. Otherwise every quarter would look like a loss until its last day. */
async function income(on: Db, range: Range): Promise<Result> {
  const [end, start] = await revenues(on, range), rows = await balances(on, sql`a.type IN ('REVENUE', 'EXPENSE') AND e.kind <> 'CLOSING' AND ${inside(range)}`);
  const spent = await many<{ id: number; materials: number; labour: number }>(on, sql`SELECT l.project_id AS id, ${toPiasters(sql`coalesce(sum(l.debit - l.credit) FILTER (WHERE a.code = ${ACCOUNT.materials}), 0)`)} AS materials, ${toPiasters(sql`coalesce(sum(l.debit - l.credit) FILTER (WHERE a.code = ${ACCOUNT.labour}), 0)`)} AS labour
    FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id JOIN accounts a ON a.id = l.account_id WHERE a.code IN (${ACCOUNT.materials}, ${ACCOUNT.labour}) AND e.kind <> 'CLOSING' AND ${inside(range)} GROUP BY 1`);
  const costs = new Map(spent.map((s) => [s.id, s]));
  const projects = end.map((p) => { const c = costs.get(p.id), materials = c?.materials ?? 0, labour = c?.labour ?? 0, revenue = p.revenue - (start.get(p.id)?.revenue ?? 0); return { p, revenue, materials, labour, profit: revenue - materials - labour }; }).filter((x) => x.revenue || x.materials || x.labour);
  const of = (code: string) => rows.find((r) => r.code === code)?.net ?? 0, revenue = sumOf(projects, (x) => x.revenue), materials = of(ACCOUNT.materials), labour = of(ACCOUNT.labour);
  const other = rows.filter((r) => r.type === 'REVENUE' && r.code !== ACCOUNT.revenue), expenses = rows.filter((r) => r.type === 'EXPENSE' && r.code !== ACCOUNT.materials && r.code !== ACCOUNT.labour), gross = revenue - materials - labour;
  return {
    tables: [
      table(['amount'], [
        line('projectRevenue', revenue), line('materials', -materials), line('labour', -labour), total('grossProfit', gross),
        ...(other.length ? [head('otherIncome'), ...other.map((r) => account(r, -r.net))] : []), ...(expenses.length ? [head('expenses'), ...expenses.map((r) => account(r, -r.net))] : []),
        total('netProfit', gross - sumOf(other, (r) => r.net) - sumOf(expenses, (r) => r.net)),
      ]),
      ...(projects.length ? [table(['revenue', 'materials', 'labour', 'profit'], [
        ...projects.map((x): FinancialLine => ({ style: 'line', name: x.p.name, projectId: x.p.id, amounts: [x.revenue, x.materials, x.labour, x.profit] })),
        total('total', revenue, sumOf(projects, (x) => x.materials), sumOf(projects, (x) => x.labour), sumOf(projects, (x) => x.profit)),
      ], 'projects')] : []),
    ],
    unposted: sumOf(end, (p) => p.unposted - (start.get(p.id)?.unposted ?? 0)), noValue: withoutValue(end).map((p) => p.name),
  };
}

/** A client who owes money is an asset, and one who paid ahead is a debt. The same goes for suppliers, so neither hides the other. */
async function balance(on: Db, { to }: Range): Promise<Result> {
  const until = upTo(sql`e.date`, to), rows = await balances(on, until), projects = await revenueAt(on, to);
  const parts = await many<{ code: string; projectId: number | null; net: number }>(on, sql`SELECT a.code, l.project_id AS "projectId", ${toPiasters(sql`sum(l.debit - l.credit)`)} AS net FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id JOIN accounts a ON a.id = l.account_id
    WHERE a.code IN (${ACCOUNT.clients}, ${ACCOUNT.suppliers}) AND ${until} GROUP BY a.code, l.project_id, l.party_id`);
  const unposted = sumOf(projects, (p) => p.unposted), waiting = new Map(projects.map((p) => [p.id, p.unposted]));
  const clients = new Map([...waiting]);
  for (const x of parts) if (x.code === ACCOUNT.clients) clients.set(x.projectId!, (clients.get(x.projectId!) ?? 0) + x.net);
  const suppliers = parts.filter((x) => x.code === ACCOUNT.suppliers).map((x) => x.net), above = (list: number[]) => sumOf(list, (v) => Math.max(v, 0)), owed = [...clients.values()];
  const plain = rows.filter((r) => r.code !== ACCOUNT.clients && r.code !== ACCOUNT.suppliers), group = (type: string, sign: 1 | -1) => plain.filter((r) => r.type === type).map((r) => account(r, r.net * sign));
  const some = (label: StatementLabel, amount: number) => (amount ? [line(label, amount)] : []);
  const assets = [...group('ASSET', 1), ...some('receivable', above(owed)), ...some('supplierAdvances', above(suppliers))];
  const debts = [...some('suppliers', above(suppliers.map((v) => -v))), ...some('advances', above(owed.map((v) => -v))), ...group('LIABILITY', -1)];
  const profit = unposted - sumOf(rows.filter((r) => r.type === 'REVENUE' || r.type === 'EXPENSE'), (r) => r.net), equity = [...group('EQUITY', -1), ...some('unclosedProfit', profit)];
  const sum = (lines: FinancialLine[]) => sumOf(lines, (l) => l.amounts[0]!);
  return {
    tables: [table(['amount'], [head('assets'), ...assets, total('totalAssets', sum(assets)), head('liabilities'), ...debts, total('totalLiabilities', sum(debts)), head('equity'), ...equity, total('totalEquity', sum(equity)), total('liabilitiesAndEquity', sum(debts) + sum(equity))])],
    unposted, noValue: withoutValue(projects).map((p) => p.name),
  };
}

/** Direct method: for every entry that touches the bank, cash or custody, the other side says what the money was for. A transfer between them has no other side. */
async function cashFlow(on: Db, range: Range): Promise<Result> {
  const cash = sql`l.account_id IN (SELECT account_id FROM cash_accounts)`;
  const rows = await many<{ type: TransactionType | null; code: string; kind: string; amount: number }>(on, sql`SELECT t.type, CASE WHEN t.id IS NULL THEN a.code ELSE '' END AS code, CASE WHEN t.id IS NULL THEN a.type ELSE '' END AS kind, ${toPiasters(sql`sum(l.credit - l.debit)`)} AS amount
    FROM journal_entries e JOIN journal_lines l ON l.entry_id = e.id JOIN accounts a ON a.id = l.account_id LEFT JOIN transactions t ON t.id = e.transaction_id
    WHERE NOT ${cash} AND ${inside(range)} AND e.id IN (SELECT l.entry_id FROM journal_lines l WHERE ${cash}) GROUP BY 1, 2, 3 HAVING sum(l.credit - l.debit) <> 0`);
  const opening = sumOf(await balances(on, sql`${cash} AND ${before(range)}`), (r) => r.net);
  const manual = rows.filter((r) => r.type === null), pick = (test: (r: (typeof rows)[number]) => boolean) => sumOf(manual.filter(test), (r) => r.amount);
  const ORDER: TransactionType[] = ['CLIENT_RECEIPT', 'PROJECT_EXPENSE', 'CONTRACTOR_PAYMENT', 'SUPPLIER_PAYMENT', 'ADMIN_EXPENSE', 'BANK_FEE'], some = (label: StatementLabel, amount: number) => (amount ? [line(label, amount)] : []);
  const operating = [...ORDER.flatMap((type) => some(type, sumOf(rows.filter((r) => r.type === type), (r) => r.amount))), ...some('taxes', pick((r) => r.code === ACCOUNT.vat)), ...some('otherOperating', pick((r) => r.kind === 'REVENUE' || r.kind === 'EXPENSE'))];
  const others = [some('investing', pick((r) => r.kind === 'ASSET')), some('financing', pick((r) => r.kind === 'EQUITY' || (r.kind === 'LIABILITY' && r.code !== ACCOUNT.vat)))].flat().map((l) => ({ ...l, style: 'total' as const }));
  const net = sumOf(rows, (r) => r.amount);
  return {
    tables: [table(['amount'], [line('openingCash', opening), head('operating'), ...operating, total('operatingNet', sumOf(operating, (l) => l.amounts[0]!)), ...others, total('net', net), total('closingCash', opening + net)])],
    unposted: 0, noValue: [],
  };
}

/** Every account: before the period, what moved in it, and after it. The year-end entry is left out on its own last day, so the year can still be read. */
async function trial(on: Db, range: Range): Promise<Result> {
  const [end, start] = await revenues(on, range), waiting = sumOf(end, (p) => p.unposted), earlier = sumOf([...start.values()], (p) => p.unposted);
  const rows = await many<Balance & { opening: number; debit: number; credit: number }>(on, sql`SELECT a.id, a.code, a.name, a.name_en AS "nameEn", a.type, ${toPiasters(sql`coalesce(sum(l.debit - l.credit) FILTER (WHERE ${before(range)}), 0)`)} AS opening,
      ${toPiasters(sql`coalesce(sum(l.debit) FILTER (WHERE ${inside(range)}), 0)`)} AS debit, ${toPiasters(sql`coalesce(sum(l.credit) FILTER (WHERE ${inside(range)}), 0)`)} AS credit
    FROM accounts a LEFT JOIN journal_lines l ON l.account_id = a.id LEFT JOIN journal_entries e ON e.id = l.entry_id AND NOT (e.kind = 'CLOSING' AND e.date IS NOT DISTINCT FROM ${range.to}::date) GROUP BY a.id ORDER BY a.code`);
  // Revenue that waits for closing is added to the same two accounts it will be posted to.
  for (const [code, sign] of [[ACCOUNT.clients, 1], [ACCOUNT.revenue, -1]] as const) {
    const row = rows.find((r) => r.code === code)!, change = (waiting - earlier) * sign;
    row.opening += earlier * sign;
    if (change > 0) row.debit += change; else row.credit -= change;
  }
  const lines = rows.filter((r) => r.opening || r.debit || r.credit).map((r) => { const closing = r.opening + r.debit - r.credit; return account(r, r.opening, r.debit, r.credit, Math.max(closing, 0), Math.max(-closing, 0)); });
  return { tables: [table(['opening', 'debit', 'credit', 'closingDebit', 'closingCredit'], [...lines, total('total', ...[0, 1, 2, 3, 4].map((i) => sumOf(lines, (l) => l.amounts[i]!)))])], unposted: waiting, noValue: withoutValue(end).map((p) => p.name) };
}

const MAKERS: Record<StatementKey, (on: Db, range: Range) => Promise<Result>> = { income, balance, cashFlow, trial };
/** All parts are read from one moment, so an entry posted meanwhile cannot make them disagree. */
export function financialStatement(key: StatementKey, range: Range): Promise<FinancialStatement> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`);
    return { key, ...range, ...(await MAKERS[key](tx, range)) };
  });
}
