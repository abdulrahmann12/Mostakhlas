import { type Db, one, sql } from '../../core/db.ts';
import { toMoney, toPiasters } from '../../core/money.ts';
import { type JournalLine, type Postable, journalLines } from './posting.ts';

export async function writeLines(on: Db, entryId: number, lines: JournalLine[], projectId: number | null, partyId: number | null): Promise<void> {
  for (const line of lines)
    await on.execute(sql`INSERT INTO journal_lines (entry_id, account_id, debit, credit, project_id, party_id) VALUES (${entryId}, (SELECT id FROM accounts WHERE code = ${line.code}), ${toMoney(line.debit)}, ${toMoney(line.credit)}, ${projectId}, ${partyId})`);
}

/** Writes the journal entry of a transaction. Call it in the same database transaction that posts it. */
export async function post(on: Db, id: number, userId: number): Promise<void> {
  const t = await one<Postable & { projectId: number | null; partyId: number | null }>(on, sql`
    SELECT t.type, ${toPiasters(sql`t.amount`)} AS amount, t.cost_type AS "costType", t.project_id AS "projectId", t.party_id AS "partyId", coalesce(p.vat_enabled, false) AS "vatEnabled",
      (SELECT a.code FROM cash_accounts c JOIN accounts a ON a.id = c.account_id WHERE c.id = t.from_id) AS "fromCode", (SELECT a.code FROM cash_accounts c JOIN accounts a ON a.id = c.account_id WHERE c.id = t.to_id) AS "toCode",
      (SELECT a.code FROM admin_categories c JOIN accounts a ON a.id = c.account_id WHERE c.id = t.category_id) AS "categoryCode"
    FROM transactions t LEFT JOIN projects p ON p.id = t.project_id WHERE t.id = ${id}`);
  const entry = await one<{ id: number }>(on, sql`INSERT INTO journal_entries (date, kind, transaction_id, created_by) SELECT date, 'TRANSACTION', id, ${userId} FROM transactions WHERE id = ${id} RETURNING id`);
  await writeLines(on, entry!.id, journalLines(t!), t!.projectId, t!.partyId);
}

/** Swaps debit and credit of what was really posted, on the cancel date. */
export async function reverse(on: Db, id: number, userId: number): Promise<void> {
  const entry = await one<{ id: number }>(on, sql`INSERT INTO journal_entries (date, kind, transaction_id, created_by) SELECT cancelled_on, 'REVERSAL', id, ${userId} FROM transactions WHERE id = ${id} RETURNING id`);
  await on.execute(sql`INSERT INTO journal_lines (entry_id, account_id, debit, credit, project_id, party_id)
    SELECT ${entry!.id}, l.account_id, l.credit, l.debit, l.project_id, l.party_id FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id WHERE e.transaction_id = ${id} AND e.kind = 'TRANSACTION' ORDER BY l.id`);
}
