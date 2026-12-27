import { type DatasetKey, type ProjectFigures, type SourceRow, TYPE_RULES, type TransactionType } from '@mostakhlas/shared';
import type { SQL } from 'drizzle-orm';
import { db, many, sql } from '../../core/db.ts';
import { AppError } from '../../core/errors.ts';
import { toPiasters, upTo } from '../../core/money.ts';
import { contractRows } from '../contracts/contracts.queries.ts';
import { costItems, projectFigures, supplierDues } from '../projects/figures.ts';
import { ACCOUNT } from '../transactions/posting.ts';

export interface Range { from: string | null; to: string | null }
/** More than this is never read into memory at once. */
const MOST_ROWS = 200_000;
async function read<T>(query: SQL): Promise<T[]> {
  const rows = await many<T>(db, sql`${query} LIMIT ${MOST_ROWS + 1}`);
  if (rows.length > MOST_ROWS) throw new AppError(422, 'too_many_rows');
  return rows;
}
/** { id, name, nameEn } of a joined table, or null. */
const named = (table: SQL, english = false) => sql`CASE WHEN ${table}.id IS NOT NULL THEN json_build_object('id', ${table}.id, 'name', ${table}.name${english ? sql`, 'nameEn', ${table}.name_en` : sql``}) END`;
const inside = (column: SQL, { from, to }: Range) => sql`${from === null ? sql`true` : sql`${column} >= ${from}::date`} AND ${upTo(column, to)}`;
const DETAILS = sql`LEFT JOIN projects p ON p.id = t.project_id LEFT JOIN work_items w ON w.id = t.work_item_id LEFT JOIN admin_categories k ON k.id = t.category_id LEFT JOIN parties y ON y.id = t.party_id`;
const state = (closed: boolean) => (closed ? 'CLOSED' : 'OPEN');

/** Every posted movement, from the journal, so a period adds up to the same as the accounts.
 *  A cancelled one is left out with its reversal when both are in the period. Otherwise each shows on its own date, the reversal below zero. */
async function movements(range: Range): Promise<SourceRow[]> {
  const rows = await read<SourceRow & { type: TransactionType; amount: number }>(sql`
    SELECT t.id AS open, e.date::text, to_char(e.date, 'YYYY-MM') AS month, t.type, CASE e.kind WHEN 'REVERSAL' THEN 'REVERSAL' ELSE 'POSTED' END AS entry, t.description, t.document_no AS "documentNo", t.cost_type AS "costType", CASE WHEN p.vat_enabled THEN 'YES' WHEN p.id IS NOT NULL THEN 'NO' END AS "vatProject",
      ${named(sql`p`)} AS project, ${named(sql`c`)} AS client, ${named(sql`w`, true)} AS "workItem", ${named(sql`k`, true)} AS category, ${named(sql`y`)} AS party, ${named(sql`f`)} AS "from", ${named(sql`o`)} AS "to",
      ${toPiasters(sql`CASE e.kind WHEN 'REVERSAL' THEN -t.amount ELSE t.amount END`)} AS amount, ${toPiasters(sql`s.vat`)} AS vat, ${toPiasters(sql`s.net`)} AS net, ${toPiasters(sql`s.cost`)} AS cost
    FROM journal_entries e JOIN transactions t ON t.id = e.transaction_id ${DETAILS} LEFT JOIN clients c ON c.id = p.client_id LEFT JOIN cash_accounts f ON f.id = t.from_id LEFT JOIN cash_accounts o ON o.id = t.to_id
    CROSS JOIN LATERAL (SELECT sum(l.credit - l.debit) FILTER (WHERE a.code = ${ACCOUNT.vat}) AS vat, sum(l.credit - l.debit) FILTER (WHERE a.code = ${ACCOUNT.clients}) AS net, sum(l.debit - l.credit) FILTER (WHERE a.code IN (${ACCOUNT.materials}, ${ACCOUNT.labour})) AS cost
      FROM journal_lines l JOIN accounts a ON a.id = l.account_id WHERE l.entry_id = e.id) s
    WHERE ${inside(sql`e.date`, range)} AND NOT (t.status = 'CANCELLED' AND ${inside(sql`t.date`, range)} AND ${inside(sql`t.cancelled_on`, range)})
    ORDER BY e.date, e.id`);
  return rows.map((r) => { const flow = TYPE_RULES[r.type].group; return { ...r, flow, received: flow === 'in' ? r.amount : null, spent: flow === 'out' ? r.amount : null }; });
}

/** Lines of the bank, cash and custody accounts. An edited entry and its reversal cancel out on the same day, so only the replacement is shown. */
const LINES = sql`SELECT l.id, c.id AS account_id, e.date, CASE WHEN e.reverses_id IS NOT NULL THEN 'REVERSAL' ELSE e.kind END AS kind, e.transaction_id, e.description, l.debit - l.credit AS change, sum(l.debit - l.credit) OVER (PARTITION BY c.id ORDER BY e.date, l.id) AS balance
  FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id JOIN cash_accounts c ON c.account_id = l.account_id WHERE NOT EXISTS (SELECT 1 FROM transactions r WHERE r.replaces_id = e.transaction_id)`;
const before = ({ from }: Range) => (from === null ? sql`x.kind = 'OPENING'` : sql`(x.kind = 'OPENING' OR x.date < ${from}::date)`);
const during = (range: Range) => sql`x.kind <> 'OPENING' AND ${inside(sql`x.date`, range)}`;

/** Each account starts with its balance before the period, then every line with the balance after it. */
async function ledger(range: Range): Promise<SourceRow[]> {
  const [openings, lines] = await Promise.all([
    many<SourceRow>(db, sql`SELECT json_build_object('id', c.id, 'name', c.name) AS account, 'OPENING' AS entry, ${range.from}::text AS date, ${toPiasters(sql`sum(x.change)`)} AS balance FROM (${LINES}) x JOIN cash_accounts c ON c.id = x.account_id WHERE ${before(range)} GROUP BY c.id HAVING sum(x.change) <> 0`),
    read<SourceRow>(sql`SELECT x.transaction_id AS open, json_build_object('id', c.id, 'name', c.name) AS account, x.date::text, to_char(x.date, 'YYYY-MM') AS month, CASE x.kind WHEN 'TRANSACTION' THEN 'POSTED' ELSE x.kind END AS entry, t.type, coalesce(t.description, x.description) AS description, t.document_no AS "documentNo",
        ${named(sql`p`)} AS project, ${named(sql`w`, true)} AS "workItem", ${named(sql`k`, true)} AS category, ${named(sql`y`)} AS party,
        ${toPiasters(sql`CASE WHEN x.change > 0 THEN x.change END`)} AS "moneyIn", ${toPiasters(sql`CASE WHEN x.change < 0 THEN -x.change END`)} AS "moneyOut", ${toPiasters(sql`x.balance`)} AS balance
      FROM (${LINES}) x JOIN cash_accounts c ON c.id = x.account_id LEFT JOIN transactions t ON t.id = x.transaction_id ${DETAILS} WHERE ${during(range)} ORDER BY array_position('{BANK,MAIN_CASH,SUB_CUSTODY}', c.type), c.name, c.id, x.date, x.id`),
  ]);
  const accounts = new Map<number, SourceRow[]>(), idOf = (r: SourceRow) => (r.account as { id: number }).id;
  for (const row of [...openings, ...lines]) accounts.get(idOf(row))?.push(row) ?? accounts.set(idOf(row), [row]);
  return [...accounts.values()].flat();
}
const cash = (range: Range) => many<SourceRow>(db, sql`
  SELECT json_build_object('id', c.id, 'name', c.name) AS account, c.type AS "accountType", u.name AS holder, ${toPiasters(sql`coalesce(s.opening, 0)`)} AS opening, ${toPiasters(sql`coalesce(s.received, 0)`)} AS "moneyIn", ${toPiasters(sql`coalesce(s.paid, 0)`)} AS "moneyOut", ${toPiasters(sql`coalesce(s.opening, 0) + coalesce(s.received, 0) - coalesce(s.paid, 0)`)} AS closing
  FROM cash_accounts c LEFT JOIN users u ON u.id = c.holder_user_id LEFT JOIN (
    SELECT x.account_id, sum(x.change) FILTER (WHERE ${before(range)}) AS opening, sum(x.change) FILTER (WHERE ${during(range)} AND x.change > 0) AS received, -sum(x.change) FILTER (WHERE ${during(range)} AND x.change < 0) AS paid FROM (${LINES}) x GROUP BY 1) s ON s.account_id = c.id
  WHERE c.archived_at IS NULL OR s.received IS NOT NULL OR s.paid IS NOT NULL ORDER BY array_position('{BANK,MAIN_CASH,SUB_CUSTODY}', c.type), c.name`);

const ALL = sql`true`;
const projectCells = (p: ProjectFigures) => ({ project: { id: p.id, name: p.name }, client: { id: p.clientId, name: p.clientName }, state: state(p.closed) });
/** Projects as they were at the end of the period, and what changed since the day before it started. */
async function projects({ from, to }: Range): Promise<SourceRow[]> {
  const [end, start] = await Promise.all([projectFigures(ALL, db, to), from === null ? [] : projectFigures(ALL, db, new Date(Date.parse(from) - 86_400_000).toISOString().slice(0, 10))]);
  const earlier = new Map(start.map((p) => [p.id, p]));
  return end.map((p) => {
    const old = earlier.get(p.id), change = (key: 'revenue' | 'profit') => (p[key] === null ? null : p[key] - (old?.[key] ?? 0));
    return {
      ...projectCells(p), code: p.code, location: p.location, contractType: p.contractType, value: p.value, paid: p.paid, remaining: p.remaining, cost: p.cost, revenue: p.revenue, profit: p.profit, clientBalance: p.clientBalance, opening: p.opening, progress: p.progress, expected: p.expected,
      periodPaid: p.paid - (old?.paid ?? 0), periodCost: p.cost - (old?.cost ?? 0), periodRevenue: change('revenue'), periodProfit: change('profit'),
    };
  });
}
async function costs({ to }: Range): Promise<SourceRow[]> {
  const [items, owners] = await Promise.all([costItems(ALL, to), projectFigures(ALL)]), byId = new Map(owners.map((p) => [p.id, p]));
  return items.map((i) => {
    const expected = i.expectedMaterials + i.expectedLabour, cost = i.materials + i.labour;
    return { ...projectCells(byId.get(i.projectId)!), workItem: { id: i.workItemId, name: i.name, nameEn: i.nameEn }, expectedMaterials: i.expectedMaterials, materials: i.materials, expectedLabour: i.expectedLabour, labour: i.labour, expected, cost, left: expected - cost };
  });
}
async function contracts({ to }: Range): Promise<SourceRow[]> {
  return (await contractRows(ALL, db, sql``, to)).map((k) => ({ party: { id: k.partyId, name: k.partyName }, project: { id: k.projectId, name: k.projectName }, state: state(k.projectClosed), workItem: { id: k.workItemId, name: k.workItemName, nameEn: k.workItemNameEn }, lastDate: k.lastDate, agreed: k.agreed, done: k.value, paid: k.paid, due: k.due }));
}
async function suppliers({ to }: Range): Promise<SourceRow[]> {
  return (await supplierDues(upTo(sql`e.date`, to))).map((s) => ({ party: { id: s.partyId, name: s.partyName }, project: s.projectId === null ? null : { id: s.projectId, name: s.projectName! }, invoiced: s.invoiced, paid: s.paid, due: s.due }));
}

/** How the records of each data set are read. */
export const SOURCES: Record<DatasetKey, (range: Range) => Promise<SourceRow[]>> = { movements, ledger, cash, projects, costs, contracts, suppliers };
