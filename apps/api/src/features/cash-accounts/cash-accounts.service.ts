import type { CashAccount, Statement, StatementRow, statementSchema } from '@mostakhlas/shared';
import type { z } from 'zod';
import { type Db, db, many, one, sql } from '../../core/db.ts';
import { notFound } from '../../core/errors.ts';
import { toPiasters } from '../../core/money.ts';
import { transactionsByIds } from '../transactions/transactions.queries.ts';

/** Balance of a cash account from the journal. "c" is the cash_accounts row. */
const BALANCE = toPiasters(sql`(SELECT coalesce(sum(l.debit - l.credit), 0) FROM journal_lines l WHERE l.account_id = c.account_id)`);
const PENDING = toPiasters(sql`(SELECT coalesce(sum(t.amount), 0) FROM transactions t WHERE t.from_id = c.id AND t.status = 'DRAFT')`);

export function listAccounts(on: Db = db, id?: number): Promise<CashAccount[]> {
  return many(on, sql`
    SELECT c.id, c.version, c.archived_at AS "archivedAt", c.name, c.type, c.holder_user_id AS "holderUserId", u.name AS "holderName", ${BALANCE} AS balance, ${PENDING} AS pending,
      (SELECT max(date)::text FROM transactions t WHERE t.status = 'POSTED' AND c.id IN (t.from_id, t.to_id)) AS "lastDate"
    FROM cash_accounts c LEFT JOIN users u ON u.id = c.holder_user_id WHERE ${id ? sql`c.id = ${id}` : sql`true`} ORDER BY array_position('{BANK,MAIN_CASH,SUB_CUSTODY}', c.type), c.name`);
}

/** Every movement on one account with the balance after it, newest first. */
export async function statement(id: number, query: z.output<typeof statementSchema>): Promise<Statement> {
  if (!(await one(db, sql`SELECT id FROM cash_accounts WHERE id = ${id}`))) throw notFound();
  // An edited entry and its reversal cancel out on the same day, so only the replacement is shown.
  const lines = sql`WITH lines AS (
    SELECT l.id, e.date, e.kind, e.transaction_id, e.description, e.reverses_id, l.debit - l.credit AS change, sum(l.debit - l.credit) OVER (ORDER BY e.date, l.id) AS balance
    FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id JOIN cash_accounts c ON c.account_id = l.account_id
    WHERE c.id = ${id} AND NOT EXISTS (SELECT 1 FROM transactions r WHERE r.replaces_id = e.transaction_id))`;
  const inRange = sql`date BETWEEN ${query.from} AND ${query.to} AND kind <> 'OPENING'`;
  const [rows, sums] = await Promise.all([
    many<Omit<StatementRow, 'transaction'> & { transactionId: number | null }>(db, sql`${lines} SELECT id AS key, date::text, (kind = 'REVERSAL' OR reverses_id IS NOT NULL) AS reversal, description, ${toPiasters(sql`change`)} AS change, ${toPiasters(sql`balance`)} AS balance, transaction_id AS "transactionId"
      FROM lines WHERE ${inRange} ORDER BY lines.date DESC, id DESC LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}`),
    one<{ total: number; opening: number; in: number; out: number }>(db, sql`${lines} SELECT (count(*) FILTER (WHERE ${inRange}))::int AS total,
      ${toPiasters(sql`coalesce(sum(change) FILTER (WHERE date < ${query.from} OR kind = 'OPENING'), 0)`)} AS opening,
      ${toPiasters(sql`coalesce(sum(change) FILTER (WHERE ${inRange} AND change > 0), 0)`)} AS in, ${toPiasters(sql`coalesce(-sum(change) FILTER (WHERE ${inRange} AND change < 0), 0)`)} AS out FROM lines`),
  ]);
  const transactions = await transactionsByIds(db, rows.flatMap((r) => r.transactionId ?? []));
  const { total, opening, in: received, out } = sums!;
  return { items: rows.map(({ transactionId, ...row }) => ({ ...row, transaction: transactionId === null ? null : transactions.get(transactionId)! })), total, opening, in: received, out, closing: opening + received - out };
}
