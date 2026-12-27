import { type ContractLine, type ContractRow, type DatedStatement, lineValue } from '@mostakhlas/shared';
import type { SQL } from 'drizzle-orm';
import { type Db, db, many, sql } from '../../core/db.ts';
import { toPiasters, upTo } from '../../core/money.ts';
import { ACCOUNT } from '../transactions/posting.ts';
import { idList } from '../projects/figures.ts';

/** Payments belong to a contract by contractor, project and work item. "k" is the contract. */
export const PAYMENTS = sql`t.type = 'CONTRACTOR_PAYMENT' AND t.party_id = k.party_id AND t.project_id = k.project_id AND t.work_item_id = k.work_item_id`;
export const CONTRACTS = sql`FROM contracts k JOIN projects p ON p.id = k.project_id JOIN parties y ON y.id = k.party_id JOIN work_items w ON w.id = k.work_item_id`;

/** Contracts with what was agreed, what the statements approve, what was paid and what is due, now or as it was on a date. */
export async function contractRows(condition: SQL, on: Db = db, page = sql``, until: string | null = null): Promise<ContractRow[]> {
  const rows = await many<Omit<ContractRow, 'agreed' | 'value' | 'due'>>(on, sql`
    SELECT k.id, k.version, k.project_id AS "projectId", p.name AS "projectName", p.archived_at IS NOT NULL AS "projectClosed", k.party_id AS "partyId", y.name AS "partyName", k.work_item_id AS "workItemId", w.name AS "workItemName", w.name_en AS "workItemNameEn",
      ${toPiasters(sql`(SELECT coalesce(sum(l.debit - l.credit), 0) FROM transactions t JOIN journal_entries e ON e.transaction_id = t.id JOIN journal_lines l ON l.entry_id = e.id JOIN accounts a ON a.id = l.account_id AND a.code = ${ACCOUNT.labour} WHERE ${PAYMENTS} AND ${upTo(sql`e.date`, until)})`)} AS paid, (SELECT max(s.date)::text FROM statements s WHERE s.contract_id = k.id AND ${upTo(sql`s.date`, until)}) AS "lastDate"
    ${CONTRACTS} WHERE ${condition} ORDER BY y.name, p.name, w.name ${page}`);
  const lines = await many<{ contractId: number; qty: number; rate: number; done: number; payout: number }>(on, sql`
    SELECT l.contract_id AS "contractId", l.qty::float8, ${toPiasters(sql`l.rate`)} AS rate, coalesce((SELECT sum(x.qty) FROM statement_lines x JOIN statements s ON s.id = x.statement_id WHERE x.line_id = l.id AND ${upTo(sql`s.date`, until)}), 0)::float8 AS done,
      coalesce((SELECT x.payout FROM statement_lines x JOIN statements s ON s.id = x.statement_id WHERE x.line_id = l.id AND ${upTo(sql`s.date`, until)} ORDER BY s.date DESC LIMIT 1), 0)::float8 AS payout
    FROM contract_lines l WHERE l.contract_id = ANY(${idList(rows.map((r) => r.id))})`);
  return rows.map((row) => {
    const mine = lines.filter((l) => l.contractId === row.id), value = mine.reduce((sum, l) => sum + lineValue(l.done, l.rate, l.payout), 0);
    return { ...row, agreed: mine.reduce((sum, l) => sum + lineValue(l.qty, l.rate), 0), value, due: value - row.paid };
  });
}
export const linesOf = (contractId: number, on: Db = db) => many<ContractLine>(on, sql`SELECT id, description, unit, qty::float8, ${toPiasters(sql`rate`)} AS rate FROM contract_lines WHERE contract_id = ${contractId} ORDER BY position, id`);
export async function statementsOf(contractId: number, on: Db = db): Promise<DatedStatement[]> {
  const rows = await many<Omit<DatedStatement, 'lines'>>(on, sql`SELECT id, date::text, version FROM statements WHERE contract_id = ${contractId} ORDER BY date`);
  const lines = await many<{ statementId: number; lineId: number; qty: number; payout: number }>(on, sql`SELECT x.statement_id AS "statementId", x.line_id AS "lineId", x.qty::float8, x.payout::float8 FROM statement_lines x JOIN statements s ON s.id = x.statement_id WHERE s.contract_id = ${contractId}`);
  return rows.map((s) => ({ ...s, lines: lines.filter((x) => x.statementId === s.id).map(({ statementId: _, ...x }) => x) }));
}
